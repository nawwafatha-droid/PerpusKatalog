const express = require('express');
const ctrl = require('../controllers/damageController');
const { verifyToken, requireRole } = require('../middleware/auth');
const upload = require('../middleware/damageUpload');

const router = express.Router();

router.use(verifyToken, requireRole('admin'));

router.get('/lookup', ctrl.lookup); // harus di atas '/:id'
router.get('/', ctrl.list);
router.get('/:id', ctrl.detail);
router.post('/', upload.single('photo'), ctrl.create);
router.put('/:id/resolve', ctrl.resolve);
router.put('/:id/extend', ctrl.extend);

module.exports = router;