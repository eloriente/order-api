const tsJest = require('ts-jest').default;

const toCommonJs = (source) =>
  source
    .replaceAll('import.meta.url', '__filename')
    .replaceAll('import.meta.dirname', '__dirname');

module.exports = {
  createTransformer(config) {
    const transformer = tsJest.createTransformer(config);
    return {
      process: (source, path, options) =>
        transformer.process(toCommonJs(source), path, options),
      getCacheKey: (source, path, options) =>
        transformer.getCacheKey(toCommonJs(source), path, options),
    };
  },
};
