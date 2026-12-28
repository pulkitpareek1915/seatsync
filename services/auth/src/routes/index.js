'use strict';

const { Router } = require('express');
const cookieParser = require('cookie-parser');
const { asyncHandler, validate, requireAuth, requireRole } = require('@seatsync/common');
const { registerSchema, loginSchema, changeRoleSchema } = require('../validators/auth.schemas');

module.exports = function registerRoutes(app, { controller, config, blacklist }) {
  const router = Router();
  const auth = requireAuth({ secret: config.JWT_ACCESS_SECRET, isRevoked: blacklist.isRevoked });

  router.use(cookieParser());

  router.post('/register', validate({ body: registerSchema }), asyncHandler(controller.register));
  router.post('/login', validate({ body: loginSchema }), asyncHandler(controller.login));
  router.post('/refresh', asyncHandler(controller.refresh));
  router.post('/logout', asyncHandler(controller.logout));
  router.post('/logout-all', auth, asyncHandler(controller.logoutAll));
  router.get('/me', auth, asyncHandler(controller.me));
  router.patch(
    '/users/:id/role',
    auth,
    requireRole('admin'),
    validate(changeRoleSchema),
    asyncHandler(controller.changeRole)
  );

  app.use('/auth', router);
};