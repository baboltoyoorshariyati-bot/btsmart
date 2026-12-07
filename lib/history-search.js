'use strict';
// Normalize Persian/Arabic digits and common letter variants before searching.
function normalize(value){return String(value??'').replace(/[۰-۹]/g,c=>String('۰۱۲۳۴۵۶۷۸۹'.indexOf(c))).replace(/[٠-٩]/g,c=>String('٠١٢٣٤٥٦٧٨٩'.indexOf(c))).replace(/ي|ى/g,'ی').replace(/ك/g,'ک').replace(/[\u200c\u200d]/g,' ').replace(/\s+/g,' ').trim().toLowerCase();}
function matches(query,values){const q=normalize(query);return !q||values.some(value=>normalize(value).includes(q));}
function orderValues(o,extra={}){return [o.orderNo,o.storeName,o.customerName,o.customerPhone,o.customer?.name,o.customer?.phone,o.dispatchPlace,extra.driverName,extra.driverPhone,extra.invoiceNumber,extra.warehouseDocumentNo];}
module.exports={normalize,matches,orderValues};
