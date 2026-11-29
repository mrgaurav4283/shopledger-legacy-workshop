'use strict';

var assert = require('node:assert/strict');
var test = require('node:test');

var invoice = require('../lib/invoice');
var pricing = require('../lib/pricing');
var reports = require('../lib/reports');

function riceOrder(overrides) {
  return Object.assign({
    id: 42,
    date: '29/11/2026',
    customer: 'Test Customer',
    paymentMode: 'cash',
    status: 'completed',
    items: [{
      id: 1,
      sku: 'RICE-001',
      name: 'Test rice',
      hsn: '1006',
      price: 100,
      qty: 1
    }],
    coupon: '',
    subtotal: 100,
    discount: 0,
    tax: 5,
    total: 105
  }, overrides || {});
}

test('invoice uses the billed HSN GST rate when order items contain HSN but no gstRate', function () {
  var order = riceOrder();

  var billed = pricing.computeTotals(order.items, order.coupon);
  var printed = invoice.computeInvoiceFigures(order);

  assert.equal(billed.tax, 5);
  assert.equal(billed.total, 105);
  assert.equal(printed.rows[0].gstPercent, 5);
  assert.equal(printed.tax, billed.tax);
  assert.equal(printed.cgst, billed.cgst);
  assert.equal(printed.sgst, billed.sgst);
  assert.equal(printed.total, billed.total);
});

test('invoice percentage coupon matches the billed discount and post-discount GST', function () {
  var items = [{
    id: 1,
    name: 'Test rice',
    hsn: '1006',
    price: 1000,
    qty: 1
  }];
  var totals = pricing.computeTotals(items, 'SAVE10');
  var printed = invoice.computeInvoiceFigures({ items: items, coupon: 'SAVE10' });

  assert.equal(totals.subtotal, 1000);
  assert.equal(totals.discount, 100);
  assert.equal(totals.tax, 45);
  assert.equal(totals.total, 945);
  assert.equal(printed.discount, totals.discount);
  assert.equal(printed.tax, totals.tax);
  assert.equal(printed.total, totals.total);
});

test('invoice applies the configured SAVE10 maximum discount like billing', function () {
  var items = [{
    id: 1,
    name: 'Test rice',
    hsn: '1006',
    price: 3000,
    qty: 1
  }];
  var totals = pricing.computeTotals(items, 'SAVE10');
  var printed = invoice.computeInvoiceFigures({ items: items, coupon: 'SAVE10' });

  assert.equal(totals.discount, 150);
  assert.equal(printed.discount, totals.discount);
  assert.equal(printed.tax, totals.tax);
  assert.equal(printed.total, totals.total);
});

test('GST reconciliation matches billed values and excludes cancelled orders', function () {
  var activeOrder = riceOrder();
  var cancelledOrder = riceOrder({
    id: 43,
    status: 'cancelled',
    subtotal: 999,
    tax: 999,
    total: 1998
  });

  var result = reports.getGstReconciliation({ orders: [activeOrder, cancelledOrder] });

  assert.equal(result.totalChecked, 1);
  assert.equal(result.mismatchCount, 0);
  assert.equal(result.totalDelta, 0);
  assert.equal(result.rows[0].ledgerTax, 5);
  assert.equal(result.rows[0].invoiceTax, 5);
  assert.equal(result.rows[0].ledgerTotal, 105);
  assert.equal(result.rows[0].invoiceTotal, 105);
  assert.equal(result.rows[0].delta, 0);
  assert.equal(result.rows[0].matched, true);
});
