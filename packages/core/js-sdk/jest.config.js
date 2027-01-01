const defineJestConfig = require("../../../define_jest_config")
module.exports = defineJestConfig({
  // SDK sources use the emitted ESM extension for relative imports.
  moduleNameMapper: { "^(\\.{1,2}/.*)\\.js$": "$1" },
})
