const express = require('express');
const multer = require('multer');
const path = require('path');
const { getAll, getOne, create, update, remove, uploadAvatar, removeAvatar } = require('../controllers/studentsController');
const { requireAuth } = require('../middleware/auth');

// Extensiones permitidas para imágenes
const ALLOWED_EXTS = ['.jpg', '.jpeg', '.png', '.gif', '.webp'];

const storage = multer.diskStorage({
  destination: (req, file, cb) => {
    cb(null, path.join(__dirname, '..', '..', 'public', 'uploads'));
  },
  filename: (req, file, cb) => {
    const ext = path.extname(file.originalname).toLowerCase();
    cb(null, `avatar-${req.params.id}-${Date.now()}${ext}`);
  },
});

const upload = multer({
  storage,
  limits: { fileSize: 2 * 1024 * 1024 }, // 2 MB
  fileFilter: (req, file, cb) => {
    const ext = path.extname(file.originalname).toLowerCase();
    if (!file.mimetype.startsWith('image/') || !ALLOWED_EXTS.includes(ext)) {
      return cb(new Error('Solo se permiten imágenes (jpg, jpeg, png, gif, webp) de hasta 2 MB.'));
    }
    cb(null, true);
  },
});

function studentsRouter(db) {
  const router = express.Router();

  router.use(requireAuth);

  // Lectura
  router.get('/', getAll(db));
  router.get('/:id', getOne(db));

  // CRUD
  router.post('/', create(db));
  router.put('/:id', update(db));
  router.delete('/:id', remove(db));

  // Avatar
  router.post('/:id/avatar', upload.single('avatar'), uploadAvatar(db));
  router.delete('/:id/avatar', removeAvatar(db));

  // Manejo de error de multer (archivo muy grande o tipo incorrecto)
  router.use((err, req, res, next) => {
    if (err.code === 'LIMIT_FILE_SIZE' || err.message.includes('Solo se permiten')) {
      return res.status(400).json({ success: false, message: err.message || 'Archivo inválido.' });
    }
    next(err);
  });

  return router;
}

module.exports = studentsRouter;
