// Tests run in Node without ES-module support, so there `import('x')` (used for screens loaded on demand) becomes
// `Promise.resolve().then(() => require('x'))`. App builds keep the real import so the web bundle is split.
const importToRequire = ({ types: t }) => ({
  visitor: {
    CallExpression(path) {
      if (path.node.callee.type !== 'Import') return;
      const load = t.arrowFunctionExpression([], t.callExpression(t.identifier('require'), path.node.arguments));
      path.replaceWith(t.callExpression(t.memberExpression(t.callExpression(t.memberExpression(t.identifier('Promise'), t.identifier('resolve')), []), t.identifier('then')), [load]));
    },
  },
});

module.exports = function (api) {
  const test = api.env('test');
  return { presets: ['babel-preset-expo'], plugins: test ? [importToRequire] : [] };
};
