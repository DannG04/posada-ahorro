const express = require('express');
const { login, logout, me, changePassword } = require('../controllers/authController');
const { requireAuth } = require('../middleware/auth');

function authRouter(db) {
  const router = express.Router();

  router.post('/login', login(db));
  router.post('/logout', requireAuth, logout);
  router.get('/me', requireAuth, me);
  router.put('/password', requireAuth, changePassword(db));

  return router;
}

module.exports = authRouter;
