'use strict';

var test = require('node:test');
var assert = require('node:assert/strict');
var invoice = require('../lib/invoice');
var pricing = require('../lib/pricing');

function order(items, coupon) {
  return {
    id: 42,
    date: '2026-11-29',
    customer: 'Test Customer',
    paymentMode: 'cash',
    status: 'completed',
    coupon: coupon || '',
    items: items,
    total: 0
  };
}

test('pricing uses the HSN slab and taxes the post-discount taxable amount', function () {
  var items = [{ id: 1, name: 'Rice', hsn: '1006', price: 100, qty: 1 }];
  var totals = pricing.computeTotals(items, '');

  assert.deepEqual({
    subtotal: totals.subtotal,
    discount: totals.discount,
    taxable: totals.taxable,
    tax: totals.tax,
    cgst: totals.cgst,
    sgst: totals.sgst,
    total: totals.total,
    lineTax: totals.lines[0].tax
  }, {
    subtotal: 100,
    discount: 0,
    taxable: 100,
    tax: 5,
    cgst: 2.5,
    sgst: 2.5,
    total: 105,
    lineTax: 5
  });
});

test('invoice uses the product HSN slab and matches POS GST totals', function () {
  var items = [{ id: 1, name: 'Rice', hsn: '1006', price: 100, qty: 1 }];
  var figures = invoice.computeInvoiceFigures(order(items));

  assert.equal(figures.subtotal, 100);
  assert.equal(figures.rows[0].gstPercent, 5);
  assert.equal(figures.tax, 5);
  assert.equal(figures.cgst, 2.5);
  assert.equal(figures.sgst, 2.5);
  assert.equal(figures.total, 105);
});

test('invoice uses the POS coupon cap and taxes the discounted taxable amount', function () {
  var items = [{ id: 1, name: 'Rice', hsn: '1006', price: 3000, qty: 1 }];
  var bill = order(items, 'SAVE10');
  var priced = pricing.computeTotals(items, bill.coupon);
  var figures = invoice.computeInvoiceFigures(bill);

  assert.deepEqual({ discount: priced.discount, tax: priced.tax, cgst: priced.cgst, sgst: priced.sgst, total: priced.total }, {
    discount: 150,
    tax: 142.5,
    cgst: 71.25,
    sgst: 71.25,
    total: 2992.5
  });
  assert.deepEqual({ discount: figures.discount, tax: figures.tax, cgst: figures.cgst, sgst: figures.sgst, total: figures.total }, {
    discount: priced.discount,
    tax: priced.tax,
    cgst: priced.cgst,
    sgst: priced.sgst,
    total: priced.total
  });
});

test('invoice shows a reconciliation notice when its computed total differs from the order ledger', function () {
  var bill = order([{ name: 'Tea', price: 100, qty: 1 }]);
  bill.total = 105;

  var html = invoice.render(bill);

  assert.match(html, /Accountant Reconciliation Notice:/);
  assert.match(html, /Invoice computed total/);
  assert.match(html, /Order Ledger recorded total/);
});

test('invoice matches the customer-billed totals and GST for an HSN-rated discounted order', function () {
  var bill = order([{ id: 5, sku: 'OIL-002', name: 'Groundnut Oil', hsn: '1508', price: 1120, qty: 2 }], 'SAVE10');
  bill.total = 2194.5;

  var priced = pricing.computeTotals(bill.items, bill.coupon);
  var figures = invoice.computeInvoiceFigures(bill);

  assert.deepEqual({
    subtotal: figures.subtotal,
    discount: figures.discount,
    tax: figures.tax,
    cgst: figures.cgst,
    sgst: figures.sgst,
    total: figures.total,
    gstPercent: figures.rows[0].gstPercent,
    lineTax: figures.rows[0].lineTax
  }, {
    subtotal: priced.subtotal,
    discount: priced.discount,
    tax: priced.tax,
    cgst: priced.cgst,
    sgst: priced.sgst,
    total: priced.total,
    gstPercent: priced.lines[0].gstPercent,
    lineTax: priced.lines[0].tax
  });
});

