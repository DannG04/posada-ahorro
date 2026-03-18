const express = require('express');
const { getAll, getOne } = require('../controllers/studentsController');
const { requireAuth } = require('../middleware/auth');

function studentsRouter(db) {
  const router = express.Router();

  router.use(requireAuth);
  router.get('/', getAll(db));
  router.get('/:id', getOne(db));

  return router;
}

module.exports = studentsRouter;
