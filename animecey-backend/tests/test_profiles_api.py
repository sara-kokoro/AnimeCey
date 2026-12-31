import os
os.environ.setdefault('DATABASE_URL', 'postgresql://test:test@localhost/test')
import unittest
from datetime import datetime, timedelta, timezone
from fastapi import FastAPI
from fastapi.testclient import TestClient
from sqlalchemy.ext.asyncio import create_async_engine, async_sessionmaker
from sqlalchemy.pool import StaticPool
from database import Base, get_db
from auth import get_current_user
from models import User
from models_app import AppProfile
from routers.profiles import router
import asyncio

class ProfileApiTests(unittest.TestCase):
    def setUp(self):
        self.engine=create_async_engine('sqlite+aiosqlite://',poolclass=StaticPool)
        self.session=async_sessionmaker(self.engine,expire_on_commit=False)
        async def init():
            async with self.engine.begin() as c: await c.run_sync(Base.metadata.create_all)
            async with self.session() as db:
                db.add_all([User(id=1,username='Test One',email='one@example.test',password_hash='unused',plan='pro',plan_expires_at=datetime.now(timezone.utc)+timedelta(days=1)),User(id=2,username='Test Two',email='two@example.test',password_hash='unused')]); await db.commit()
        asyncio.run(init())
        async def db_override():
            async with self.session() as db: yield db
        async def user_override():
            async with self.session() as db: return await db.get(User,1)
        app=FastAPI(); app.include_router(router,prefix='/api/profiles')
        app.dependency_overrides[get_db]=db_override
        app.dependency_overrides[get_current_user]=user_override
        self.client=TestClient(app)
    def tearDown(self): self.client.close(); asyncio.run(self.engine.dispose())
    def test_profile_create_update_limit_and_delete(self):
        r=self.client.get('/api/profiles'); self.assertEqual(r.status_code,200); self.assertEqual(len(r.json()),1)
        r=self.client.post('/api/profiles',json={'name':'Deux','avatar':'anime/local.jpg'}); self.assertEqual(r.status_code,201); pid=r.json()['id']
        self.assertEqual(self.client.post('/api/profiles',json={'name':'Trois'}).status_code,403)
        self.assertEqual(self.client.put(f'/api/profiles/{pid}',json={'name':'Deux modifié'}).json()['name'],'Deux modifié')
        self.assertEqual(self.client.delete(f'/api/profiles/{pid}').status_code,204)
        self.assertEqual(len(self.client.get('/api/profiles').json()),1)
    def test_other_profile_private(self):
        async def seed():
            async with self.session() as db: db.add(AppProfile(id=50,user_id=2,name='Privé',avatar='')); await db.commit()
        asyncio.run(seed())
        self.assertEqual(self.client.put('/api/profiles/50',json={'name':'Intrusion'}).status_code,404)
