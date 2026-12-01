
const router = require('express').Router();
const ctrl = require('../controllers/transactionController');
const { verifyToken, requireRole } = require('../middleware/auth');

router.use(verifyToken);

router.get('/stats', requireRole('admin'), ctrl.stats);
router.get('/damages', requireRole('admin'), ctrl.damageLog);
router.get('/', requireRole('admin'), ctrl.listAll);
router.post('/borrow', requireRole('admin'), ctrl.borrow);
router.post('/return', requireRole('admin'), ctrl.returnBook);

module.exports = router;
