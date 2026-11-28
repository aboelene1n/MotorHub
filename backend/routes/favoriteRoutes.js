const express = require('express');
const router = express.Router();
const { idParam } = require('../lib/http');
router.param('vehicleId', idParam('vehicleId'));

const { addFavorite, getFavorites, removeFavorite } = require('../controllers/favoriteController');

const { protect } = require('../middleware/authMiddleware');

router.use(protect);

router.post('/', addFavorite);
router.get('/', getFavorites);
router.delete('/:vehicleId', removeFavorite);

module.exports = router;
