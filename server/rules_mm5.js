/**
 * Re-export MM5 rules from the rules directory
 * This file exists for backward compatibility with learningManager.js
 */

const { RULE_SPECS_MM5, RULE_PACKS } = require("./rules/mm5");

module.exports = { RULE_SPECS_MM5, RULE_PACKS };

