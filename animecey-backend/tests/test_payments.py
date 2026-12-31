import os
os.environ.setdefault('DATABASE_URL', 'postgresql://test:test@localhost/test')
import unittest
from types import SimpleNamespace
from decimal import Decimal
from routers.plans import price, verified_payment, payment_data, match_network

class PaymentTests(unittest.TestCase):
    def test_monthly_prices(self): self.assertEqual(price('pro',1,'XOF'),Decimal('600')); self.assertEqual(price('mage',1,'XOF'),Decimal('1200'))
    def test_price_matches_app(self): self.assertEqual(price('pro',3,'XOF'),Decimal('1490')); self.assertEqual(price('mage',12,'XOF'),Decimal('11950'))
    def test_raw_saspay_response(self): self.assertEqual(payment_data({'status':'SUCCESS'})['status'],'SUCCESS')
    def test_saspay_wrong_amount_rejected(self):
        o=SimpleNamespace(amount='600',currency='XOF',provider_payment_id='test-payment')
        self.assertFalse(verified_payment(o,{'id':'test-payment','status':'SUCCESS','requested_amount':'1','currency':'XOF'},'saspay'))
        self.assertTrue(verified_payment(o,{'id':'test-payment','status':'SUCCESS','requested_amount':'600','currency':'XOF'},'saspay'))
    def test_moneyfusion_wrong_transaction_rejected(self):
        o=SimpleNamespace(amount='1200',currency='XOF',provider_payment_id='test-payment')
        self.assertFalse(verified_payment(o,{'tokenPay':'other','statut':'paid','Montant':1200},'moneyfusion'))
        self.assertTrue(verified_payment(o,{'tokenPay':'test-payment','statut':'paid','Montant':1200},'moneyfusion'))
    def test_country_is_required(self): self.assertIsNone(match_network('TG','MTN',[{'name':'MTN','code':'mtn','is_active':True}],[]))
    def test_mixx_alias(self): self.assertEqual(match_network('TG','Mixx by Yas',[{'name':'Togocel','code':'togocel','country':1}], [{'id':1,'iso_code':'TG'}]),'togocel')
