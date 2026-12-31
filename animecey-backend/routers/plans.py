from __future__ import annotations
import json, logging, secrets, string
from datetime import datetime, timedelta, timezone
from decimal import Decimal, ROUND_HALF_UP
from typing import Any
import httpx
from fastapi import APIRouter, Depends, HTTPException, Request
from pydantic import BaseModel, Field
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession
from auth import get_current_user, require_admin
from config import settings
from database import get_db
from models import User
from models_payments import PlanOrder, PlanCode
from services.plan_codes import issue_code, redeem_code

log = logging.getLogger(__name__)
router = APIRouter()

# Opérateurs proposés par le marchand. Le code réseau SasPay est résolu à partir de /networks/.
# MoneyFusion est utilisé en secours uniquement pour les réseaux que le marchand y a configurés.
COUNTRIES: dict[str, dict[str, Any]] = {
 "TG":{"name":"Togo","saspay":["Mixx by Yas","Moov Money"],"mf":[]},
 "BJ":{"name":"Bénin","saspay":["Celtis","MTN","Moov"],"mf":[]},
 "BF":{"name":"Burkina Faso","saspay":["Orange","Moov"],"mf":[]},
 "CI":{"name":"Côte d'Ivoire","saspay":["Orange","MTN","Moov","Wave","Djamo"],"mf":[]},
 "ML":{"name":"Mali","saspay":[],"mf":["Moov","Orange"]},
 "NE":{"name":"Niger","saspay":["Airtel"],"mf":["Zamina","Amana","Moov","Nita"]},
 "CM":{"name":"Cameroun","saspay":["MTN","Orange"],"mf":[]},
 "CG":{"name":"Congo-Brazzaville","saspay":["Airtel","MTN"],"mf":[]},
 "GA":{"name":"Gabon","saspay":["Airtel","Moov"],"mf":[]},
 "GH":{"name":"Ghana","saspay":["Airtel","MTN","Vodafone"],"mf":[]},
 "GN":{"name":"Guinée","saspay":["MTN"],"mf":["Orange","Kulu"]},
 "KE":{"name":"Kenya","saspay":["Airtel","M-Pesa"],"mf":[]},
 "NG":{"name":"Nigeria","saspay":["Tous les banques"],"mf":[]},
 "UG":{"name":"Ouganda","saspay":["Airtel","MTN"],"mf":[]},
 "CD":{"name":"RDC","saspay":["Airtel","Orange","Vodacom"],"mf":[]},
 "SN":{"name":"Sénégal","saspay":["Wave","Orange","Djamo"],"mf":[]},
 "SL":{"name":"Sierra Leone","saspay":["Orange"],"mf":[]},
 "TZ":{"name":"Tanzanie","saspay":["Airtel","Vodacom","Halo Pesa"],"mf":[]},
 "RW":{"name":"Rwanda","saspay":["MTN","Airtel"],"mf":[]},
 "TD":{"name":"Tchad","saspay":[],"mf":["Moov"]},
}
CRYPTO = ["BTC","USDT (tous réseaux)","USDT (TON)","USDT (TRC20)","USDT (ERC20)","USDT (BEP20)","USDT (Polygon)","USDT (Avalanche)","USDT (Base)","USDT (Arbitrum)","USDT (Optimism)","USDT (Solana)","USDT (Robinhood)","ETH","GRAM (TON)","BNB","SOLANA","TRON","LTC"]
MONTHLY = {"pro": Decimal("600"), "mage": Decimal("1200")}
WORLD = {"pro": Decimal("1"), "mage": Decimal("2")}

def price(plan: str, months: int, currency: str) -> Decimal:
    if plan not in MONTHLY or months not in (1,3,12): raise HTTPException(422,"Plan ou durée invalide")
    base = MONTHLY[plan] * months if currency == "XOF" else WORLD[plan] * months
    if months > 1: base = (base * Decimal("0.83") / (Decimal("10") if currency == "XOF" else Decimal("1"))).quantize(Decimal("1" if currency == "XOF" else "0.01"), rounding=ROUND_HALF_UP) * (Decimal("10") if currency == "XOF" else Decimal("1"))
    return base

def contact_info():
    return {"whatsapp":settings.PLAN_PAYMENT_WHATSAPP,"telegram":settings.PLAN_PAYMENT_TELEGRAM,"email":settings.PLAN_PAYMENT_EMAIL}

def saspay_base() -> str:
    if settings.SASPAY_API_KEY.startswith("sk_test_"):
        return "https://sandbox-api.saspay.me/api/v1"
    return settings.SASPAY_BASE_URL

def payment_data(payload):
    return payload.get("data", payload) if isinstance(payload,dict) else {}

def fallback_networks(country, cfg):
    try:
        mapping=json.loads(settings.MONEYFUSION_FALLBACK_NETWORKS_JSON or "{}")
        configured=mapping.get(country, [])
        return set(cfg["mf"]) | (set(configured) if isinstance(configured,list) else set())
    except (ValueError, TypeError): return set(cfg["mf"])

def verified_payment(order, data, provider):
    if provider=="saspay":
        if str(data.get("status", "")).upper() != "SUCCESS" or str(data.get("id", "")) != order.provider_payment_id: return False
        amount=data.get("requested_amount")
        # Conversion : accepter uniquement les valeurs obtenues chez le prestataire à l'initialisation,
        # jamais un taux ni un montant fourni par le téléphone ou par le webhook.
        initialized=payment_data(getattr(order,"provider_payload",None) or {})
        expected_currency=str(initialized.get("currency") or order.currency).upper()
        expected_amount=initialized.get("requested_amount") or order.amount
        if str(data.get("currency", "")).upper()!=expected_currency: return False
    else:
        if str(data.get("statut", "")).lower() != "paid" or str(data.get("tokenPay", "")) != order.provider_payment_id: return False
        amount=data.get("Montant")
        expected_amount=order.amount
    try: return Decimal(str(amount)) == Decimal(str(expected_amount))
    except Exception: return False

def new_ref(): return "MAGI-" + ''.join(secrets.choice(string.ascii_uppercase+string.digits) for _ in range(10))

class CheckoutBody(BaseModel):
    plan: str
    months: int = 1
    method: str
    country: str = "TG"
    currency: str | None = None
    operator: str | None = None
    phone: str | None = None
    crypto: str | None = None

class ManualProofBody(BaseModel):
    reference: str
    sender_email: str | None = None
    transaction_reference: str | None = None
    note: str | None = None

async def saspay_networks(client: httpx.AsyncClient) -> list[dict]:
    if not settings.SASPAY_API_KEY: return []
    r=await client.get(saspay_base()+"/networks/",headers={"Authorization":f"Bearer {settings.SASPAY_API_KEY}"},params={"page_size":100})
    r.raise_for_status(); data=r.json(); return data.get("results", data.get("data", [])) if isinstance(data,dict) else data

async def saspay_countries(client: httpx.AsyncClient) -> list[dict]:
    r=await client.get("https://api.saspay.me/api/v1/countries/"); r.raise_for_status(); data=r.json(); return data.get("results",data.get("data",[])) if isinstance(data,dict) else data

def match_network(country: str, operator: str, networks: list[dict], countries: list[dict]) -> str | None:
    country_ids={str(c.get("id")):str(c.get("iso_code",c.get("code",""))).upper() for c in countries}
    aliases={"mixx by yas":["mixx","yas","togocel"],"moov money":["moov"],"mtn":["mtn"],"orange":["orange"],"wave":["wave"],"djamo":["djamo"],"airtel":["airtel"],"vodafone":["vodafone","telecel"],"m-pesa":["mpesa","m-pesa"],"mpesa":["mpesa","m-pesa"],"halo pesa":["halo"],"celtis":["celtis","celtiis"],"tous les banques":["bank","bank transfer","bank_transfer","allbanks"]}
    wanted=aliases.get(operator.lower(),[operator.lower()])
    for n in networks:
        iso=country_ids.get(str(n.get("country")),str(n.get("country_code","")).upper())
        if iso != country: continue
        name=str(n.get("name","")).lower(); code=str(n.get("code","")).lower()
        if any(a in name or a in code for a in wanted) and n.get("is_active",True): return str(n.get("code"))
    return None

async def create_saspay(order: PlanOrder, body: CheckoutBody, user: User) -> dict:
    async with httpx.AsyncClient(timeout=25) as c:
        nets=await saspay_networks(c); countries=await saspay_countries(c)
        code=match_network(body.country.upper(), body.operator or "", nets, countries)
        if not code: raise RuntimeError("SASPAY_NETWORK_UNAVAILABLE")
        payload={"amount":str(Decimal(order.amount).quantize(Decimal("0.01"))),"currency":order.currency,"country":body.country.upper(),"network":code,"description":f"MagiStream {order.plan.title()} - {order.months} mois ({order.reference})","customer":{"email":user.email,"first_name":user.username,"last_name":"MagiStream","phone":body.phone or ""}}
        r=await c.post(saspay_base()+"/payments/softpay/",headers={"Authorization":f"Bearer {settings.SASPAY_API_KEY}","Idempotency-Key":order.reference,"Content-Type":"application/json"},json=payload)
        data=r.json();
        if r.status_code >= 400:
            err=data.get("error",{})
            msg=str(err.get("message",data) if isinstance(err,dict) else err)
            if any(x in msg.lower() for x in ("unavailable","not available","unsupported","network","invalid_method")): raise RuntimeError("SASPAY_NETWORK_UNAVAILABLE")
            raise RuntimeError("SASPAY_ERROR: "+msg[:250])
        d=data.get("data",data)
        return {"id":d.get("id"),"url":d.get("checkout_url") or None,"status":d.get("status","PENDING"),"payload":data,"instructions":d.get("instructions", ""),"bank_transfer":d.get("bank_transfer")}

async def create_moneyfusion(order: PlanOrder, user: User, body: CheckoutBody) -> dict:
    if not settings.MONEYFUSION_API_URL: raise RuntimeError("MONEYFUSION_NOT_CONFIGURED")
    payload={"totalPrice":int(Decimal(order.amount)),"article":[{"MagiStream - "+order.plan.title():int(Decimal(order.amount))}],"personal_Info":[{"userId":user.id,"orderId":order.id,"reference":order.reference}],"numeroSend":body.phone or "00000000","nomclient":user.username,"return_url":settings.PLAN_PAYMENT_RETURN_URL,"webhook_url":settings.PLAN_PAYMENT_WEBHOOK_BASE+"/api/plans/webhooks/moneyfusion"}
    async with httpx.AsyncClient(timeout=25) as c:
        r=await c.post(settings.MONEYFUSION_API_URL,json=payload,headers={"Content-Type":"application/json"}); r.raise_for_status(); data=r.json()
    if not data.get("statut") or not data.get("token") or not data.get("url"): raise RuntimeError("MONEYFUSION_CREATE_FAILED")
    return {"id":data["token"],"url":data["url"],"status":"pending","payload":data}

async def activate_order(db: AsyncSession, order: PlanOrder):
    order=(await db.execute(select(PlanOrder).where(PlanOrder.id==order.id).with_for_update().execution_options(populate_existing=True))).scalar_one()
    if order.status == "paid": return
    await db.execute(select(User.id).where(User.id==order.user_id).with_for_update())
    user=(await db.execute(select(User).where(User.id==order.user_id).with_for_update().execution_options(populate_existing=True))).scalar_one_or_none()
    if not user: return
    now=datetime.now(timezone.utc)
    current=user.plan_expires_at
    if current and current.tzinfo is None: current=current.replace(tzinfo=timezone.utc)
    start=current if user.plan in ("pro","mage") and current and current>now else now
    user.plan=order.plan
    user.plan_expires_at=start+timedelta(days=30*order.months)
    order.status="paid"; order.activated_at=now
    await db.commit()

@router.get("/catalog")
async def plan_catalog():
    return {"plans":[{"id":"pro","name":"Pro","monthly":{"XOF":600,"EUR":1,"USD":1}},{"id":"mage","name":"Mage","monthly":{"XOF":1200,"EUR":2,"USD":2}}],"periods":[1,3,12],"discount":0.17,"countries":COUNTRIES,"crypto":CRYPTO,"manual_methods":["paypal","crypto"]}

@router.post("/checkout")
async def checkout(body: CheckoutBody, user: User=Depends(get_current_user), db: AsyncSession=Depends(get_db)):
    country=body.country.upper(); cfg=COUNTRIES.get(country); method=body.method.lower()
    if body.plan not in MONTHLY or body.months not in (1,3,12): raise HTTPException(422,"Plan ou durée invalide")
    currency=body.currency or ("XOF" if cfg else "EUR" if country in {"FR","BE","DE","ES","IT","PT","NL","LU","AT","IE","FI","GR"} else "USD")
    if currency not in ("XOF", "EUR", "USD"): raise HTTPException(422,"Devise non prise en charge pour les plans")
    if method=="mobile_money" and (not cfg or not (cfg["saspay"] or cfg["mf"])): raise HTTPException(400,"Le paiement mobile n'est pas configuré pour ce pays. Utilise PayPal ou crypto.")
    if method=="mobile_money" and body.operator not in (cfg["saspay"]+cfg["mf"]): raise HTTPException(422,"Opérateur non configuré pour ce pays")
    if method=="mobile_money" and currency != "XOF": raise HTTPException(422,"Les paiements Mobile Money sont facturés en XOF et convertis par le prestataire")
    if method=="mobile_money" and (not body.operator or not body.phone): raise HTTPException(422,"Opérateur et numéro requis")
    if method not in ("mobile_money","paypal","crypto"): raise HTTPException(422,"Méthode invalide")
    if method == "crypto" and body.crypto and body.crypto not in CRYPTO: raise HTTPException(422,"Cryptomonnaie ou réseau non pris en charge")
    amount=price(body.plan,body.months,currency)
    order=PlanOrder(reference=new_ref(),user_id=user.id,plan=body.plan,months=body.months,amount=str(amount),currency=currency,country=country,method=method,operator=body.operator,phone=body.phone,provider="manual" if method!="mobile_money" else "saspay")
    db.add(order); await db.commit(); await db.refresh(order)
    if method=="mobile_money":
        try:
            if body.operator in cfg["mf"]:
                result=await create_moneyfusion(order,user,body); order.provider="moneyfusion"
            else:
                if not settings.SASPAY_API_KEY: raise RuntimeError("SASPAY_NOT_CONFIGURED")
                try: result=await create_saspay(order,body,user)
                except RuntimeError as exc:
                    if str(exc)=="SASPAY_NETWORK_UNAVAILABLE" and body.operator in fallback_networks(country, cfg):
                        result=await create_moneyfusion(order,user,body); order.provider="moneyfusion"
                    else: raise
            order.provider_payment_id=result["id"]; order.payment_url=result["url"]; order.provider_payload=result["payload"]; order.status="pending"; await db.commit()
            return {"reference":order.reference,"status":order.status,"provider":order.provider,"pay_url":order.payment_url,"instructions":result.get("instructions",""),"bank_transfer":result.get("bank_transfer"),"amount":order.amount,"currency":order.currency}
        except RuntimeError as exc:
            order.status="failed"; order.provider_payload={"error":str(exc)}; await db.commit()
            raise HTTPException(503,"Ce réseau est momentanément indisponible. Essaie un autre moyen de paiement.")
        except Exception as exc:
            log.warning("Plan payment init failed: %s", type(exc).__name__); order.status="failed"; await db.commit(); raise HTTPException(502,"Impossible de démarrer le paiement mobile.")
    # Paiement manuel : aucun accès n'est activé avant validation admin.
    if method=="paypal":
        order.manual_details={"receiver_email_env":"PAYPAL_RECEIVER_EMAIL","receiver_email":settings.PAYPAL_RECEIVER_EMAIL,"instructions":"Envoie le montant exact via PayPal, puis contacte l'équipe avec la capture et l'adresse email expéditrice."}
    else:
        try: addresses=json.loads(settings.PLAN_CRYPTO_ADDRESSES_JSON or "{}")
        except Exception: addresses={}
        order.manual_details={"crypto":body.crypto or "A préciser avec l'équipe","addresses":addresses,"instructions":"Contacte l'équipe pour recevoir l'adresse et le réseau exacts. N'envoie jamais de fonds avant confirmation de l'adresse."}
    await db.commit()
    return {"reference":order.reference,"status":"pending_manual","method":method,"amount":order.amount,"currency":currency,"details":order.manual_details,"contact":contact_info()}

@router.post("/manual-proof")
async def manual_proof(body: ManualProofBody,user:User=Depends(get_current_user),db:AsyncSession=Depends(get_db)):
    order=(await db.execute(select(PlanOrder).where(PlanOrder.reference==body.reference,PlanOrder.user_id==user.id))).scalar_one_or_none()
    if not order or order.method not in ("paypal","crypto") or order.status!="pending": raise HTTPException(404,"Commande manuelle introuvable")
    order.manual_details={**(order.manual_details or {}),"sender_email":body.sender_email,"transaction_reference":body.transaction_reference,"note":body.note,"proof_submitted_at":datetime.now(timezone.utc).isoformat()}
    await db.commit(); return {"detail":"Informations transmises. Le paiement sera vérifié manuellement.","reference":order.reference}

@router.get("/orders/{reference}")
async def order_status(reference:str,user:User=Depends(get_current_user),db:AsyncSession=Depends(get_db)):
    order=(await db.execute(select(PlanOrder).where(PlanOrder.reference==reference,PlanOrder.user_id==user.id))).scalar_one_or_none()
    if not order: raise HTTPException(404,"Commande introuvable")
    if order.status=="pending" and order.provider=="saspay" and order.provider_payment_id and settings.SASPAY_API_KEY:
        try:
            async with httpx.AsyncClient(timeout=15) as c:
                r=await c.get(saspay_base()+f"/payments/{order.provider_payment_id}/verify/",headers={"Authorization":f"Bearer {settings.SASPAY_API_KEY}"}); r.raise_for_status(); d=payment_data(r.json())
            if verified_payment(order,d,"saspay"): await activate_order(db,order)
            elif str(d.get("status","")).upper() in ("FAILED","CANCELLED","EXPIRED"): order.status="failed"; await db.commit()
        except Exception: log.warning("SasPay status verification failed for %s",reference)
    elif order.status=="pending" and order.provider=="moneyfusion" and order.provider_payment_id:
        try:
            async with httpx.AsyncClient(timeout=15) as c: r=await c.get("https://pay.moneyfusion.net/paiementNotif/"+order.provider_payment_id); r.raise_for_status(); d=payment_data(r.json())
            if verified_payment(order,d,"moneyfusion"): await activate_order(db,order)
            elif str(d.get("statut","")).lower() in ("failure","no paid"): order.status="failed"; await db.commit()
        except Exception: log.warning("MoneyFusion status verification failed for %s",reference)
    return {"reference":order.reference,"status":order.status,"plan":order.plan,"months":order.months,"expires_at":(await db.get(User,user.id)).plan_expires_at}

@router.post("/webhooks/saspay")
async def saspay_webhook(request:Request,db:AsyncSession=Depends(get_db)):
    payload=await request.json(); pid=str(payload.get("payment_id") or payload.get("id") or payload.get("data",{}).get("id") or "")
    if not pid: return {"ok":True,"ignored":True}
    order=(await db.execute(select(PlanOrder).where(PlanOrder.provider_payment_id==pid,PlanOrder.provider=="saspay"))).scalar_one_or_none()
    if not order: return {"ok":True,"ignored":True}
    # Le webhook n'accorde jamais le plan sur sa seule déclaration : on relit le statut chez SasPay.
    if not settings.SASPAY_API_KEY: return {"ok":False}
    async with httpx.AsyncClient(timeout=20) as c:
        r=await c.get(saspay_base()+f"/payments/{pid}/verify/",headers={"Authorization":f"Bearer {settings.SASPAY_API_KEY}"}); r.raise_for_status(); d=payment_data(r.json())
    if verified_payment(order,d,"saspay"): await activate_order(db,order)
    return {"ok":True}

@router.post("/webhooks/moneyfusion")
async def moneyfusion_webhook(request:Request,db:AsyncSession=Depends(get_db)):
    payload=await request.json(); token=str(payload.get("tokenPay") or "")
    order=(await db.execute(select(PlanOrder).where(PlanOrder.provider_payment_id==token,PlanOrder.provider=="moneyfusion"))).scalar_one_or_none()
    if not order: return {"ok":True,"ignored":True}
    # Toujours re-vérifier via l'endpoint officiel MoneyFusion avant activation.
    async with httpx.AsyncClient(timeout=20) as c: r=await c.get("https://pay.moneyfusion.net/paiementNotif/"+token); r.raise_for_status(); d=payment_data(r.json())
    if verified_payment(order,d,"moneyfusion"): await activate_order(db,order)
    return {"ok":True}

@router.get("/admin/orders")
async def admin_orders(status:str="pending",_:User=Depends(require_admin),db:AsyncSession=Depends(get_db)):
    rows=(await db.execute(select(PlanOrder).where(PlanOrder.status==status).order_by(PlanOrder.created_at))).scalars().all()
    return [{"id":o.id,"reference":o.reference,"user_id":o.user_id,"plan":o.plan,"months":o.months,"amount":o.amount,"currency":o.currency,"method":o.method,"provider":o.provider,"manual_details":o.manual_details,"created_at":o.created_at} for o in rows]

@router.post("/admin/orders/{reference}/approve")
async def approve_manual(reference:str,_:User=Depends(require_admin),db:AsyncSession=Depends(get_db)):
    order=(await db.execute(select(PlanOrder).where(PlanOrder.reference==reference).with_for_update())).scalar_one_or_none()
    if not order or order.method not in ("paypal","crypto") or order.status!="pending": raise HTTPException(404,"Commande manuelle à valider introuvable")
    code=await issue_code(db,order.plan,order.months,order.id)
    order.status="code_issued"; await db.commit()
    return {"detail":"Code généré. À transmettre au client après vérification du paiement.","reference":reference,"code":code.code}

class RedeemBody(BaseModel):
    code: str = Field(min_length=6,max_length=48)

@router.post("/redeem")
async def redeem(body:RedeemBody,user:User=Depends(get_current_user),db:AsyncSession=Depends(get_db)):
    fresh=await redeem_code(db,user,body.code)
    from schemas import UserPublic
    return UserPublic.model_validate(fresh)
