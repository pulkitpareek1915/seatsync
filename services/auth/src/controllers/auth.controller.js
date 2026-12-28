'use strict';

const { readBearer } = require('@seatsync/common');

const REFRESH_COOKIE = 'refresh_token';

function createAuthController({ authService, config }) {
  const cookieOptions = {
    httpOnly: true, // JavaScript in the browser can't read it, so XSS can't steal it
    secure: config.COOKIE_SECURE, // HTTPS only in production
    sameSite: 'strict', // not sent on requests from other sites (CSRF protection)
    path: '/',
  };

  function setRefreshCookie(res, issued) {
    res.cookie(REFRESH_COOKIE, issued.refreshToken, {
      ...cookieOptions,
      expires: issued.refreshExpiresAt,
    });
  }

  function requestMeta(req) {
    return { userAgent: req.get('user-agent'), ip: req.ip };
  }

  return {
    async register(req, res) {
      const result = await authService.register(req.body, requestMeta(req));
      setRefreshCookie(res, result);
      res.status(201).json({ user: result.user, accessToken: result.accessToken });
    },

    async login(req, res) {
      const result = await authService.login(req.body, requestMeta(req));
      setRefreshCookie(res, result);
      res.json({ user: result.user, accessToken: result.accessToken });
    },

    async refresh(req, res) {
      try {
        const issued = await authService.refresh(req.cookies[REFRESH_COOKIE], requestMeta(req));
        setRefreshCookie(res, issued);
        res.json({ accessToken: issued.accessToken });
      } catch (err) {
        res.clearCookie(REFRESH_COOKIE, cookieOptions);
        throw err;
      }
    },

    async logout(req, res) {
      await authService.logout({
        refreshToken: req.cookies[REFRESH_COOKIE],
        accessToken: readBearer(req),
      });
      res.clearCookie(REFRESH_COOKIE, cookieOptions);
      res.status(204).end();
    },

    async logoutAll(req, res) {
      await authService.logoutAll(req.user.id, readBearer(req));
      res.clearCookie(REFRESH_COOKIE, cookieOptions);
      res.status(204).end();
    },

    async me(req, res) {
      const user = await authService.getUser(req.user.id);
      res.json({ user });
    },

    async changeRole(req, res) {
      const user = await authService.changeRole(req.params.id, req.body.role);
      res.json({ user });
    },
  };
}

module.exports = { createAuthController, REFRESH_COOKIE };