
const router = require('express').Router();
const ctrl = require('../controllers/bookController');
const upload = require('../middleware/uploadMiddleware');
const { verifyToken, requireRole } = require('../middleware/auth');

router.use(verifyToken);

router.get('/categories', ctrl.listCategories);
router.get('/', ctrl.listBooks);
router.get('/qr/:payload', requireRole('admin'), ctrl.getBookByQr);
router.get('/:id/status', ctrl.bookStatus);
router.get('/:id', ctrl.getBook);

router.post('/', requireRole('admin'), upload.single('cover'), ctrl.createBook);
router.put('/:id', requireRole('admin'), upload.single('cover'), ctrl.updateBook);
router.delete('/:id', requireRole('admin'), ctrl.deleteBook);

module.exports = router;
