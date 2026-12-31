import unittest
from datetime import datetime, timedelta, timezone
from types import SimpleNamespace
from services.app_policy import SESSIONS, REQUESTS, effective_plan, request_allowed, displaced_sessions

class PolicyTests(unittest.TestCase):
    def test_free_session(self): self.assertEqual(displaced_sessions([1,2], SESSIONS['free']), [1])
    def test_pro_sessions(self): self.assertEqual(displaced_sessions([1,2,3], SESSIONS['pro']), [1])
    def test_mage_sessions(self): self.assertEqual(displaced_sessions(list(range(7)), SESSIONS['mage']), [0])
    def test_free_requests(self): self.assertTrue(request_allowed('free',4)); self.assertFalse(request_allowed('free',5))
    def test_pro_requests(self): self.assertTrue(request_allowed('pro',14)); self.assertFalse(request_allowed('pro',15))
    def test_mage_requests(self): self.assertTrue(request_allowed('mage',100000))
    def test_expired_plan(self): self.assertEqual(effective_plan(SimpleNamespace(plan='mage',plan_expires_at=datetime.now(timezone.utc)-timedelta(seconds=1))), 'free')
