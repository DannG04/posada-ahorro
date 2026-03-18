const express = require('express');
const { login, logout, me } = require('../controllers/authController');
const { requireAuth } = require('../middleware/auth');

function authRouter(db) {
  const router = express.Router();

  router.post('/login', login(db));
  router.post('/logout', requireAuth, logout);
  router.get('/me', requireAuth, me);

  return router;
}

module.exports = authRouter;
