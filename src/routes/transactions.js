const express = require('express');
const { getByStudent, createTransaction } = require('../controllers/transactionsController');
const { requireAuth } = require('../middleware/auth');

function transactionsRouter(db) {
  const router = express.Router();

  router.use(requireAuth);
  router.get('/student/:id', getByStudent(db));
  router.post('/student/:id', createTransaction(db));

  return router;
}

module.exports = transactionsRouter;
