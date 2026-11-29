'use strict';

var test = require('node:test');
var assert = require('node:assert/strict');

var coupons = require('../lib/coupons');
var invoice = require('../lib/invoice');
var pricing = require('../lib/pricing');
var reports = require('../lib/reports');
var tax = require('../lib/tax');

function riceLine(price, qty) {
  return {
    id: 1,
    sku: 'RICE-001',
    name: 'Rice',
    hsn: '1006',
    price: price,
    qty: qty
  };
}

test('CURRENT BEHAVIOUR: order pricing uses HSN GST and applies WELCOME discount before tax', function () {
  var totals = pricing.computeTotals([riceLine(100, 1)], 'WELCOME');

  assert.equal(totals.subtotal, 100);
  assert.equal(totals.discount, 5);
  assert.equal(totals.taxable, 95);
  assert.equal(totals.tax, 4.75);
  assert.equal(totals.cgst, 2.38);
  assert.equal(totals.sgst, 2.37);
  assert.equal(totals.total, 99.75);
  assert.equal(totals.lines[0].gstPercent, 5);
});

test('CURRENT BEHAVIOUR: invoice uses the HSN GST slab when gstRate is absent', function () {
  var figures = invoice.computeInvoiceFigures({
    items: [riceLine(100, 1)],
    coupon: ''
  });

  assert.equal(tax.getSlabPercent(riceLine(100, 1)), 5);
  assert.equal(figures.rows[0].gstPercent, 5);
  assert.equal(figures.rows[0].lineTax, 5);
  assert.equal(figures.tax, 5);
  assert.equal(figures.cgst, 2.5);
  assert.equal(figures.sgst, 2.5);
  assert.equal(figures.total, 105);
});

test('CURRENT BEHAVIOUR: invoice uses the same WELCOME discount and post-discount GST as billing', function () {
  var item = riceLine(100, 1);
  var billed = pricing.computeTotals([item], 'WELCOME');
  var figures = invoice.computeInvoiceFigures({
    items: [item],
    coupon: 'WELCOME'
  });

  assert.equal(billed.total, 99.75);
  assert.equal(figures.subtotal, 100);
  assert.equal(figures.tax, billed.tax);
  assert.equal(figures.discount, billed.discount);
  assert.equal(figures.total, billed.total);
});

test('CURRENT BEHAVIOUR: invoice applies no SAVE10 discount below its minimum subtotal', function () {
  var item = riceLine(100, 1);
  var validation = coupons.validate('SAVE10', 100);
  var billed = pricing.computeTotals([item], 'SAVE10');
  var figures = invoice.computeInvoiceFigures({
    items: [item],
    coupon: 'SAVE10'
  });

  assert.equal(validation.valid, false);
  assert.equal(billed.discount, 0);
  assert.equal(figures.discount, billed.discount);
  assert.equal(figures.total, billed.total);
});

test('CURRENT BEHAVIOUR: invoice applies SAVE10 maximum discount and matching GST', function () {
  var item = riceLine(1000, 2);
  var billed = pricing.computeTotals([item], 'SAVE10');
  var figures = invoice.computeInvoiceFigures({
    items: [item],
    coupon: 'SAVE10'
  });

  assert.equal(billed.discount, 150);
  assert.equal(billed.tax, 92.5);
  assert.equal(billed.total, 1942.5);
  assert.equal(figures.discount, billed.discount);
  assert.equal(figures.tax, billed.tax);
  assert.equal(figures.total, billed.total);
});

test('CURRENT BEHAVIOUR: invoice line rows show HSN GST after the allocated coupon discount', function () {
  var figures = invoice.computeInvoiceFigures({
    items: [riceLine(100, 1)],
    coupon: 'WELCOME'
  });

  assert.deepEqual(figures.rows[0], {
    name: 'Rice',
    sku: 'RICE-001',
    hsn: '1006',
    qty: 1,
    price: 100,
    gstPercent: 5,
    line: 100,
    lineTax: 4.75
  });
  assert.equal(figures.discount, 5);
});

test('CURRENT BEHAVIOUR: GST reconciliation reports matching saved order and invoice totals', function () {
  var item = riceLine(100, 1);
  var billed = pricing.computeTotals([item], 'WELCOME');
  var order = {
    id: 42,
    date: '29/11/2026',
    customer: 'Test Customer',
    coupon: 'WELCOME',
    status: 'completed',
    items: [item],
    subtotal: billed.subtotal,
    discount: billed.discount,
    tax: billed.tax,
    total: billed.total
  };
  var reconciliation = reports.getGstReconciliation({ orders: [order] });

  assert.equal(reconciliation.totalChecked, 1);
  assert.equal(reconciliation.mismatchCount, 0);
  assert.equal(reconciliation.totalDelta, 0);
  assert.equal(reconciliation.rows[0].invoiceTax, billed.tax);
  assert.equal(reconciliation.rows[0].invoiceTotal, billed.total);
  assert.equal(reconciliation.rows[0].delta, 0);
  assert.equal(reconciliation.rows[0].matched, true);
});

test('invoice total and GST match the amounts saved for the order', function () {
  var item = riceLine(100, 1);
  var billed = pricing.computeTotals([item], 'WELCOME');
  var figures = invoice.computeInvoiceFigures({
    items: [item],
    coupon: 'WELCOME',
    subtotal: billed.subtotal,
    discount: billed.discount,
    tax: billed.tax,
    total: billed.total
  });

  assert.equal(figures.subtotal, billed.subtotal);
  assert.equal(figures.discount, billed.discount);
  assert.equal(figures.tax, billed.tax);
  assert.equal(figures.cgst, billed.cgst);
  assert.equal(figures.sgst, billed.sgst);
  assert.equal(figures.total, billed.total);
  assert.equal(figures.rows[0].gstPercent, billed.lines[0].gstPercent);
  assert.equal(figures.rows[0].lineTax, billed.lines[0].tax);
});
