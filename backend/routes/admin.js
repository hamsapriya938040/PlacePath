const express    = require('express');
const router     = express.Router();
const controller = require('../controllers/adminController');
const auth       = require('../middleware/auth');

router.get  ('/dashboard',         auth(['admin']), controller.getDashboard);
router.post ('/stats/compute',     auth(['admin']), controller.computePlacementStats);
router.get  ('/stats',             auth(['admin']), controller.getPlacementStats);
router.get  ('/stats/dept-wise',   auth(['admin']), controller.getDeptWiseStats);
router.get  ('/filter-options',    auth(['admin']), controller.getFilterOptions);

module.exports = router;