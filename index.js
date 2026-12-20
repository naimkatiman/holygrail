export { loadFiles, analyze, available, views } from './lib/workspace.js'
export { verifySignals, defaults } from './lib/proof.js'
export { report, checkReport, rowCSV, method, shaText } from './lib/reports.js'
export { spreadStats } from './lib/spreads.js'
export {
  SPREAD_SCHEMA,
  ACCOUNT_TYPES,
  normalizeBroker,
  normalizeAccountType,
  normalizeSymbol,
  buildSpreadReceipt,
  verifySpreadReceipt,
  aggregateSpreadIndex
} from './lib/spread-index.js'
export { checkArchive, checkCosts, fingerprint } from './lib/records.js'
export { example, exampleWithCharges, template } from './lib/examples.js'
export { tradeReview, reviewCSV } from './lib/trade-review.js'
export { decode, readMarket, FILE_LIMIT } from './lib/files.js'
