'use strict';

const { ValidationError } = require('../errors');

// Validates req.body / req.query / req.params against zod schemas.
// Parsed values replace the originals, so handlers get trimmed, typed data.
function validate(schemas) {
  return (req, _res, next) => {
    const details = [];

    for (const part of ['params', 'query', 'body']) {
      if (!schemas[part]) continue;
      const result = schemas[part].safeParse(req[part] ?? {});
      if (!result.success) {
        for (const issue of result.error.issues) {
          details.push({ in: part, field: issue.path.join('.'), message: issue.message });
        }
      } else if (part === 'query') {
        // req.query is a getter in Express 5, so don't reassign it
        req.validatedQuery = result.data;
      } else {
        req[part] = result.data;
      }
    }

    if (details.length) return next(new ValidationError(details));
    next();
  };
}

module.exports = { validate };