var express = require('express');
var router = express.Router();
var { runScreener, getSectors } = require('../services/screener');

router.get('/', function (req, res) {
  res.render('screener', {
    sectors: getSectors(),
    filters: { cap: 'all', sector: 'all', minRR: '2', demo: '' },
    result: null,
    error: null,
  });
});

router.get('/scan', async function (req, res) {
  const filters = {
    cap: req.query.cap || 'all',
    sector: req.query.sector || 'all',
    minRR: req.query.minRR || '2',
    demo: req.query.demo === '1' ? '1' : '',
  };

  let result = null;
  let error = null;
  try {
    result = await runScreener({
      cap: filters.cap,
      sector: filters.sector,
      minRR: parseFloat(filters.minRR) || 2,
      demo: filters.demo === '1',
    });
  } catch (err) {
    error = err.message || 'Scan failed';
  }

  res.render('screener', {
    sectors: getSectors(),
    filters,
    result,
    error,
  });
});

module.exports = router;
