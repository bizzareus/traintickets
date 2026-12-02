"use strict";
/*
 * ATTENTION: An "eval-source-map" devtool has been used.
 * This devtool is neither made for production nor for readable output files.
 * It uses "eval()" calls to create a separate source file with attached SourceMaps in the browser devtools.
 * If you are trying to read the output file, select a different devtool (https://webpack.js.org/configuration/devtool/)
 * or disable the default devtool with "devtool: false".
 * If you are looking for production-ready output files, see mode: "production" (https://webpack.js.org/configuration/mode/).
 */
(() => {
  var exports = {};
  exports.id = "proxy";
  exports.ids = ["proxy"];
  exports.modules = {
    /***/ "(middleware)/./lib/auth0.ts":
      /*!**********************!*\
  !*** ./lib/auth0.ts ***!
  \**********************/
      /***/ (
        __unused_webpack_module,
        __webpack_exports__,
        __webpack_require__,
      ) => {
        eval(
          '__webpack_require__.r(__webpack_exports__);\n/* harmony export */ __webpack_require__.d(__webpack_exports__, {\n/* harmony export */   getAuth0Client: () => (/* binding */ getAuth0Client)\n/* harmony export */ });\n/* harmony import */ var _auth0_nextjs_auth0_server__WEBPACK_IMPORTED_MODULE_0__ = __webpack_require__(/*! @auth0/nextjs-auth0/server */ "(middleware)/./node_modules/@auth0/nextjs-auth0/dist/server/index.js");\n\nlet cachedAuth0 = null;\n/**\n * Auth0 Regular Web Application session, constructed lazily so unconfigured\n * local/dev environments don\'t emit constructor warnings on startup.\n */ function getAuth0Client() {\n    if (!cachedAuth0) {\n        cachedAuth0 = new _auth0_nextjs_auth0_server__WEBPACK_IMPORTED_MODULE_0__.Auth0Client({\n            routes: {\n                callback: "/callback"\n            },\n            noContentProfileResponseWhenUnauthenticated: true,\n            authorizationParameters: {\n                audience: "https://api.lastberth.com",\n                scope: "openid profile email phone"\n            }\n        });\n    }\n    return cachedAuth0;\n}\n//# sourceURL=[module]\n//# sourceMappingURL=data:application/json;charset=utf-8;base64,eyJ2ZXJzaW9uIjozLCJmaWxlIjoiKG1pZGRsZXdhcmUpLy4vbGliL2F1dGgwLnRzIiwibWFwcGluZ3MiOiI7Ozs7O0FBQXlEO0FBRXpELElBQUlDLGNBQWtDO0FBRXRDOzs7Q0FHQyxHQUNNLFNBQVNDO0lBQ2QsSUFBSSxDQUFDRCxhQUFhO1FBQ2hCQSxjQUFjLElBQUlELG1FQUFXQSxDQUFDO1lBQzVCRyxRQUFRO2dCQUNOQyxVQUFVO1lBQ1o7WUFDQUMsNkNBQTZDO1lBQzdDQyx5QkFBeUI7Z0JBQ3ZCQyxVQUFVO2dCQUNWQyxPQUFPO1lBQ1Q7UUFDRjtJQUNGO0lBQ0EsT0FBT1A7QUFDVCIsInNvdXJjZXMiOlsiL1VzZXJzL2thcnRpa2Fyb3JhL0RvY3VtZW50cy9wZXJzb25hbC90cmFpbnRpY2tldHMvbGliL2F1dGgwLnRzIl0sInNvdXJjZXNDb250ZW50IjpbImltcG9ydCB7IEF1dGgwQ2xpZW50IH0gZnJvbSBcIkBhdXRoMC9uZXh0anMtYXV0aDAvc2VydmVyXCI7XG5cbmxldCBjYWNoZWRBdXRoMDogQXV0aDBDbGllbnQgfCBudWxsID0gbnVsbDtcblxuLyoqXG4gKiBBdXRoMCBSZWd1bGFyIFdlYiBBcHBsaWNhdGlvbiBzZXNzaW9uLCBjb25zdHJ1Y3RlZCBsYXppbHkgc28gdW5jb25maWd1cmVkXG4gKiBsb2NhbC9kZXYgZW52aXJvbm1lbnRzIGRvbid0IGVtaXQgY29uc3RydWN0b3Igd2FybmluZ3Mgb24gc3RhcnR1cC5cbiAqL1xuZXhwb3J0IGZ1bmN0aW9uIGdldEF1dGgwQ2xpZW50KCk6IEF1dGgwQ2xpZW50IHtcbiAgaWYgKCFjYWNoZWRBdXRoMCkge1xuICAgIGNhY2hlZEF1dGgwID0gbmV3IEF1dGgwQ2xpZW50KHtcbiAgICAgIHJvdXRlczoge1xuICAgICAgICBjYWxsYmFjazogXCIvY2FsbGJhY2tcIixcbiAgICAgIH0sXG4gICAgICBub0NvbnRlbnRQcm9maWxlUmVzcG9uc2VXaGVuVW5hdXRoZW50aWNhdGVkOiB0cnVlLFxuICAgICAgYXV0aG9yaXphdGlvblBhcmFtZXRlcnM6IHtcbiAgICAgICAgYXVkaWVuY2U6IFwiaHR0cHM6Ly9hcGkubGFzdGJlcnRoLmNvbVwiLFxuICAgICAgICBzY29wZTogXCJvcGVuaWQgcHJvZmlsZSBlbWFpbCBwaG9uZVwiLFxuICAgICAgfSxcbiAgICB9KTtcbiAgfVxuICByZXR1cm4gY2FjaGVkQXV0aDA7XG59XG4iXSwibmFtZXMiOlsiQXV0aDBDbGllbnQiLCJjYWNoZWRBdXRoMCIsImdldEF1dGgwQ2xpZW50Iiwicm91dGVzIiwiY2FsbGJhY2siLCJub0NvbnRlbnRQcm9maWxlUmVzcG9uc2VXaGVuVW5hdXRoZW50aWNhdGVkIiwiYXV0aG9yaXphdGlvblBhcmFtZXRlcnMiLCJhdWRpZW5jZSIsInNjb3BlIl0sImlnbm9yZUxpc3QiOltdLCJzb3VyY2VSb290IjoiIn0=\n//# sourceURL=webpack-internal:///(middleware)/./lib/auth0.ts\n',
        );

        /***/
      },

    /***/ "(middleware)/./node_modules/next/dist/build/webpack/loaders/next-middleware-loader.js?absolutePagePath=%2FUsers%2Fkartikarora%2FDocuments%2Fpersonal%2Ftraintickets%2Fproxy.ts&page=%2Fproxy&rootDir=%2FUsers%2Fkartikarora%2FDocuments%2Fpersonal%2Ftraintickets&matchers=&preferredRegion=&middlewareConfig=e30%3D!":
      /*!****************************************************************************************************************************************************************************************************************************************************************************************************************!*\
  !*** ./node_modules/next/dist/build/webpack/loaders/next-middleware-loader.js?absolutePagePath=%2FUsers%2Fkartikarora%2FDocuments%2Fpersonal%2Ftraintickets%2Fproxy.ts&page=%2Fproxy&rootDir=%2FUsers%2Fkartikarora%2FDocuments%2Fpersonal%2Ftraintickets&matchers=&preferredRegion=&middlewareConfig=e30%3D! ***!
  \****************************************************************************************************************************************************************************************************************************************************************************************************************/
      /***/ (
        __unused_webpack_module,
        __webpack_exports__,
        __webpack_require__,
      ) => {
        eval(
          '__webpack_require__.r(__webpack_exports__);\n/* harmony export */ __webpack_require__.d(__webpack_exports__, {\n/* harmony export */   "default": () => (__WEBPACK_DEFAULT_EXPORT__),\n/* harmony export */   handler: () => (/* binding */ handler)\n/* harmony export */ });\n/* harmony import */ var next_dist_build_adapter_setup_node_env_external__WEBPACK_IMPORTED_MODULE_0__ = __webpack_require__(/*! next/dist/build/adapter/setup-node-env.external */ "next/dist/build/adapter/setup-node-env.external");\n/* harmony import */ var next_dist_build_adapter_setup_node_env_external__WEBPACK_IMPORTED_MODULE_0___default = /*#__PURE__*/__webpack_require__.n(next_dist_build_adapter_setup_node_env_external__WEBPACK_IMPORTED_MODULE_0__);\n/* harmony import */ var next_dist_server_web_globals__WEBPACK_IMPORTED_MODULE_1__ = __webpack_require__(/*! next/dist/server/web/globals */ "(middleware)/./node_modules/next/dist/server/web/globals.js");\n/* harmony import */ var next_dist_server_web_globals__WEBPACK_IMPORTED_MODULE_1___default = /*#__PURE__*/__webpack_require__.n(next_dist_server_web_globals__WEBPACK_IMPORTED_MODULE_1__);\n/* harmony import */ var next_dist_server_web_adapter__WEBPACK_IMPORTED_MODULE_2__ = __webpack_require__(/*! next/dist/server/web/adapter */ "(middleware)/./node_modules/next/dist/server/web/adapter.js");\n/* harmony import */ var next_dist_server_web_adapter__WEBPACK_IMPORTED_MODULE_2___default = /*#__PURE__*/__webpack_require__.n(next_dist_server_web_adapter__WEBPACK_IMPORTED_MODULE_2__);\n/* harmony import */ var next_dist_server_lib_incremental_cache__WEBPACK_IMPORTED_MODULE_3__ = __webpack_require__(/*! next/dist/server/lib/incremental-cache */ "(middleware)/./node_modules/next/dist/server/lib/incremental-cache/index.js");\n/* harmony import */ var next_dist_server_lib_incremental_cache__WEBPACK_IMPORTED_MODULE_3___default = /*#__PURE__*/__webpack_require__.n(next_dist_server_lib_incremental_cache__WEBPACK_IMPORTED_MODULE_3__);\n/* harmony import */ var _proxy_ts__WEBPACK_IMPORTED_MODULE_4__ = __webpack_require__(/*! ./proxy.ts */ "(middleware)/./proxy.ts");\n/* harmony import */ var next_dist_client_components_is_next_router_error__WEBPACK_IMPORTED_MODULE_5__ = __webpack_require__(/*! next/dist/client/components/is-next-router-error */ "(middleware)/./node_modules/next/dist/client/components/is-next-router-error.js");\n/* harmony import */ var next_dist_client_components_is_next_router_error__WEBPACK_IMPORTED_MODULE_5___default = /*#__PURE__*/__webpack_require__.n(next_dist_client_components_is_next_router_error__WEBPACK_IMPORTED_MODULE_5__);\n/* harmony import */ var next_dist_server_web_utils__WEBPACK_IMPORTED_MODULE_6__ = __webpack_require__(/*! next/dist/server/web/utils */ "(middleware)/./node_modules/next/dist/server/web/utils.js");\n/* harmony import */ var next_dist_server_web_utils__WEBPACK_IMPORTED_MODULE_6___default = /*#__PURE__*/__webpack_require__.n(next_dist_server_web_utils__WEBPACK_IMPORTED_MODULE_6__);\n\n\n\n\nconst incrementalCacheHandler = null\n// Import the userland code.\n;\n\n\n\nconst mod = {\n    ..._proxy_ts__WEBPACK_IMPORTED_MODULE_4__\n};\nconst page = "/proxy";\nconst isProxy = page === \'/proxy\' || page === \'/src/proxy\';\nconst handlerUserland = (isProxy ? mod.proxy : mod.middleware) || mod.default;\nclass ProxyMissingExportError extends Error {\n    constructor(message){\n        super(message);\n        // Stack isn\'t useful here, remove it considering it spams logs during development.\n        this.stack = \'\';\n    }\n}\n// TODO: This spams logs during development. Find a better way to handle this.\n// Removing this will spam "fn is not a function" logs which is worse.\nif (typeof handlerUserland !== \'function\') {\n    throw new ProxyMissingExportError(`The ${isProxy ? \'Proxy\' : \'Middleware\'} file "${page}" must export a function named \\`${isProxy ? \'proxy\' : \'middleware\'}\\` or a default function.`);\n}\n// Proxy will only sent out the FetchEvent to next server,\n// so load instrumentation module here and track the error inside proxy module.\nfunction errorHandledHandler(fn) {\n    return async (...args)=>{\n        try {\n            return await fn(...args);\n        } catch (err) {\n            // In development, error the navigation API usage in runtime,\n            // since it\'s not allowed to be used in proxy as it\'s outside of react component tree.\n            if (true) {\n                if ((0,next_dist_client_components_is_next_router_error__WEBPACK_IMPORTED_MODULE_5__.isNextRouterError)(err)) {\n                    err.message = `Next.js navigation API is not allowed to be used in ${isProxy ? \'Proxy\' : \'Middleware\'}.`;\n                    throw err;\n                }\n            }\n            const req = args[0];\n            const url = new URL(req.url);\n            const resource = url.pathname + url.search;\n            await (0,next_dist_server_web_globals__WEBPACK_IMPORTED_MODULE_1__.edgeInstrumentationOnRequestError)(err, {\n                path: resource,\n                method: req.method,\n                headers: Object.fromEntries(req.headers.entries())\n            }, {\n                routerKind: \'Pages Router\',\n                routePath: \'/proxy\',\n                routeType: \'proxy\',\n                revalidateReason: undefined\n            });\n            throw err;\n        }\n    };\n}\nconst internalHandler = async (opts)=>{\n    if (true) {\n        var _opts_request_requestMeta, _opts_request_requestMeta1;\n        // This mirrors what `RouteModule#prepare` does for routes\n        // edge runtime handles loading instrumentation at the edge adapter level\n        const { join, relative } = __webpack_require__(/*! node:path */ "node:path");\n        const { ensureInstrumentationRegistered } = __webpack_require__(/*! next/dist/server/lib/router-utils/instrumentation-globals.external */ "next/dist/server/lib/router-utils/instrumentation-globals.external");\n        const absoluteProjectDir = join(/* turbopackIgnore: true */ process.cwd(), ((_opts_request_requestMeta = opts.request.requestMeta) == null ? void 0 : _opts_request_requestMeta.relativeProjectDir) || \'\');\n        const absoluteDistDir = (_opts_request_requestMeta1 = opts.request.requestMeta) == null ? void 0 : _opts_request_requestMeta1.distDir;\n        const distDir = absoluteDistDir ? relative(absoluteProjectDir, absoluteDistDir) : \'.next\';\n        await ensureInstrumentationRegistered(absoluteProjectDir, distDir);\n    }\n    return (0,next_dist_server_web_adapter__WEBPACK_IMPORTED_MODULE_2__.adapter)({\n        ...opts,\n        IncrementalCache: next_dist_server_lib_incremental_cache__WEBPACK_IMPORTED_MODULE_3__.IncrementalCache,\n        incrementalCacheHandler,\n        page,\n        handler: errorHandledHandler(handlerUserland)\n    });\n};\nasync function handler(request, ctx) {\n    const result = await internalHandler({\n        request: {\n            url: request.url,\n            method: request.method,\n            headers: (0,next_dist_server_web_utils__WEBPACK_IMPORTED_MODULE_6__.toNodeOutgoingHttpHeaders)(request.headers),\n            nextConfig: {\n                basePath: "",\n                i18n: "",\n                trailingSlash: Boolean(false),\n                experimental: {\n                    cacheLife: {"default":{"stale":300,"revalidate":900,"expire":4294967294},"seconds":{"stale":30,"revalidate":1,"expire":60},"minutes":{"stale":300,"revalidate":60,"expire":3600},"hours":{"stale":300,"revalidate":3600,"expire":86400},"days":{"stale":300,"revalidate":86400,"expire":604800},"weeks":{"stale":300,"revalidate":604800,"expire":2592000},"max":{"stale":300,"revalidate":2592000,"expire":31536000}},\n                    authInterrupts: Boolean(false),\n                    clientParamParsingOrigins: []\n                }\n            },\n            page: {\n                name: page\n            },\n            body: request.method !== \'GET\' && request.method !== \'HEAD\' ? request.body ?? undefined : undefined,\n            waitUntil: ctx.waitUntil,\n            requestMeta: ctx.requestMeta,\n            signal: ctx.signal || new AbortController().signal\n        }\n    });\n    ctx.waitUntil == null ? void 0 : ctx.waitUntil.call(ctx, result.waitUntil);\n    return result.response;\n}\n// backwards compat for non-adapter setups\n/* harmony default export */ const __WEBPACK_DEFAULT_EXPORT__ = (internalHandler);\n\n//# sourceMappingURL=middleware.js.map\n//# sourceURL=[module]\n//# sourceMappingURL=data:application/json;charset=utf-8;base64,eyJ2ZXJzaW9uIjozLCJmaWxlIjoiKG1pZGRsZXdhcmUpLy4vbm9kZV9tb2R1bGVzL25leHQvZGlzdC9idWlsZC93ZWJwYWNrL2xvYWRlcnMvbmV4dC1taWRkbGV3YXJlLWxvYWRlci5qcz9hYnNvbHV0ZVBhZ2VQYXRoPSUyRlVzZXJzJTJGa2FydGlrYXJvcmElMkZEb2N1bWVudHMlMkZwZXJzb25hbCUyRnRyYWludGlja2V0cyUyRnByb3h5LnRzJnBhZ2U9JTJGcHJveHkmcm9vdERpcj0lMkZVc2VycyUyRmthcnRpa2Fyb3JhJTJGRG9jdW1lbnRzJTJGcGVyc29uYWwlMkZ0cmFpbnRpY2tldHMmbWF0Y2hlcnM9JnByZWZlcnJlZFJlZ2lvbj0mbWlkZGxld2FyZUNvbmZpZz1lMzAlM0QhIiwibWFwcGluZ3MiOiI7Ozs7Ozs7Ozs7Ozs7Ozs7OztBQUF5RDtBQUNuQjtBQUNpQjtBQUNtQjtBQUMxRTtBQUNBO0FBQ0EsQ0FBbUM7QUFDOEM7QUFDSTtBQUNkO0FBQ3ZFO0FBQ0EsT0FBTyxzQ0FBSTtBQUNYO0FBQ0E7QUFDQTtBQUNBO0FBQ0E7QUFDQTtBQUNBO0FBQ0E7QUFDQTtBQUNBO0FBQ0E7QUFDQTtBQUNBO0FBQ0E7QUFDQSw2Q0FBNkMsa0NBQWtDLFFBQVEsS0FBSyxtQ0FBbUMsaUNBQWlDO0FBQ2hLO0FBQ0E7QUFDQTtBQUNBO0FBQ0E7QUFDQTtBQUNBO0FBQ0EsVUFBVTtBQUNWO0FBQ0E7QUFDQSxnQkFBZ0IsSUFBcUM7QUFDckQsb0JBQW9CLG1HQUFpQjtBQUNyQyx5RkFBeUYsaUNBQWlDO0FBQzFIO0FBQ0E7QUFDQTtBQUNBO0FBQ0E7QUFDQTtBQUNBLGtCQUFrQiwrRkFBaUM7QUFDbkQ7QUFDQTtBQUNBO0FBQ0EsYUFBYTtBQUNiO0FBQ0E7QUFDQTtBQUNBO0FBQ0EsYUFBYTtBQUNiO0FBQ0E7QUFDQTtBQUNBO0FBQ0E7QUFDQSxRQUFRLElBQW1DO0FBQzNDO0FBQ0E7QUFDQTtBQUNBLGdCQUFnQixpQkFBaUIsRUFBRSxtQkFBTyxDQUFDLDRCQUFXO0FBQ3RELGdCQUFnQixrQ0FBa0MsRUFBRSxtQkFBTyxDQUFDLDhJQUFvRTtBQUNoSTtBQUNBO0FBQ0E7QUFDQTtBQUNBO0FBQ0EsV0FBVyxxRUFBTztBQUNsQjtBQUNBLHdCQUF3QjtBQUN4QjtBQUNBO0FBQ0E7QUFDQSxLQUFLO0FBQ0w7QUFDTztBQUNQO0FBQ0E7QUFDQTtBQUNBO0FBQ0EscUJBQXFCLHFGQUF5QjtBQUM5QztBQUNBLDBCQUEwQixFQUE0QjtBQUN0RCxzQkFBc0IsRUFBOEI7QUFDcEQsdUNBQXVDLEtBQWlDO0FBQ3hFO0FBQ0EsK0JBQStCLDJZQUE2QjtBQUM1RCw0Q0FBNEMsS0FBK0M7QUFDM0YsK0NBQStDLEVBQStDO0FBQzlGO0FBQ0EsYUFBYTtBQUNiO0FBQ0E7QUFDQSxhQUFhO0FBQ2I7QUFDQTtBQUNBO0FBQ0E7QUFDQTtBQUNBLEtBQUs7QUFDTDtBQUNBO0FBQ0E7QUFDQTtBQUNBLGlFQUFlLGVBQWUsRUFBQzs7QUFFL0IiLCJzb3VyY2VzIjpbIiJdLCJzb3VyY2VzQ29udGVudCI6WyJpbXBvcnQgXCJuZXh0L2Rpc3QvYnVpbGQvYWRhcHRlci9zZXR1cC1ub2RlLWVudi5leHRlcm5hbFwiO1xuaW1wb3J0IFwibmV4dC9kaXN0L3NlcnZlci93ZWIvZ2xvYmFsc1wiO1xuaW1wb3J0IHsgYWRhcHRlciB9IGZyb20gXCJuZXh0L2Rpc3Qvc2VydmVyL3dlYi9hZGFwdGVyXCI7XG5pbXBvcnQgeyBJbmNyZW1lbnRhbENhY2hlIH0gZnJvbSBcIm5leHQvZGlzdC9zZXJ2ZXIvbGliL2luY3JlbWVudGFsLWNhY2hlXCI7XG5jb25zdCBpbmNyZW1lbnRhbENhY2hlSGFuZGxlciA9IG51bGxcbi8vIEltcG9ydCB0aGUgdXNlcmxhbmQgY29kZS5cbmltcG9ydCAqIGFzIF9tb2QgZnJvbSBcIi4vcHJveHkudHNcIjtcbmltcG9ydCB7IGVkZ2VJbnN0cnVtZW50YXRpb25PblJlcXVlc3RFcnJvciB9IGZyb20gXCJuZXh0L2Rpc3Qvc2VydmVyL3dlYi9nbG9iYWxzXCI7XG5pbXBvcnQgeyBpc05leHRSb3V0ZXJFcnJvciB9IGZyb20gXCJuZXh0L2Rpc3QvY2xpZW50L2NvbXBvbmVudHMvaXMtbmV4dC1yb3V0ZXItZXJyb3JcIjtcbmltcG9ydCB7IHRvTm9kZU91dGdvaW5nSHR0cEhlYWRlcnMgfSBmcm9tIFwibmV4dC9kaXN0L3NlcnZlci93ZWIvdXRpbHNcIjtcbmNvbnN0IG1vZCA9IHtcbiAgICAuLi5fbW9kXG59O1xuY29uc3QgcGFnZSA9IFwiL3Byb3h5XCI7XG5jb25zdCBpc1Byb3h5ID0gcGFnZSA9PT0gJy9wcm94eScgfHwgcGFnZSA9PT0gJy9zcmMvcHJveHknO1xuY29uc3QgaGFuZGxlclVzZXJsYW5kID0gKGlzUHJveHkgPyBtb2QucHJveHkgOiBtb2QubWlkZGxld2FyZSkgfHwgbW9kLmRlZmF1bHQ7XG5jbGFzcyBQcm94eU1pc3NpbmdFeHBvcnRFcnJvciBleHRlbmRzIEVycm9yIHtcbiAgICBjb25zdHJ1Y3RvcihtZXNzYWdlKXtcbiAgICAgICAgc3VwZXIobWVzc2FnZSk7XG4gICAgICAgIC8vIFN0YWNrIGlzbid0IHVzZWZ1bCBoZXJlLCByZW1vdmUgaXQgY29uc2lkZXJpbmcgaXQgc3BhbXMgbG9ncyBkdXJpbmcgZGV2ZWxvcG1lbnQuXG4gICAgICAgIHRoaXMuc3RhY2sgPSAnJztcbiAgICB9XG59XG4vLyBUT0RPOiBUaGlzIHNwYW1zIGxvZ3MgZHVyaW5nIGRldmVsb3BtZW50LiBGaW5kIGEgYmV0dGVyIHdheSB0byBoYW5kbGUgdGhpcy5cbi8vIFJlbW92aW5nIHRoaXMgd2lsbCBzcGFtIFwiZm4gaXMgbm90IGEgZnVuY3Rpb25cIiBsb2dzIHdoaWNoIGlzIHdvcnNlLlxuaWYgKHR5cGVvZiBoYW5kbGVyVXNlcmxhbmQgIT09ICdmdW5jdGlvbicpIHtcbiAgICB0aHJvdyBuZXcgUHJveHlNaXNzaW5nRXhwb3J0RXJyb3IoYFRoZSAke2lzUHJveHkgPyAnUHJveHknIDogJ01pZGRsZXdhcmUnfSBmaWxlIFwiJHtwYWdlfVwiIG11c3QgZXhwb3J0IGEgZnVuY3Rpb24gbmFtZWQgXFxgJHtpc1Byb3h5ID8gJ3Byb3h5JyA6ICdtaWRkbGV3YXJlJ31cXGAgb3IgYSBkZWZhdWx0IGZ1bmN0aW9uLmApO1xufVxuLy8gUHJveHkgd2lsbCBvbmx5IHNlbnQgb3V0IHRoZSBGZXRjaEV2ZW50IHRvIG5leHQgc2VydmVyLFxuLy8gc28gbG9hZCBpbnN0cnVtZW50YXRpb24gbW9kdWxlIGhlcmUgYW5kIHRyYWNrIHRoZSBlcnJvciBpbnNpZGUgcHJveHkgbW9kdWxlLlxuZnVuY3Rpb24gZXJyb3JIYW5kbGVkSGFuZGxlcihmbikge1xuICAgIHJldHVybiBhc3luYyAoLi4uYXJncyk9PntcbiAgICAgICAgdHJ5IHtcbiAgICAgICAgICAgIHJldHVybiBhd2FpdCBmbiguLi5hcmdzKTtcbiAgICAgICAgfSBjYXRjaCAoZXJyKSB7XG4gICAgICAgICAgICAvLyBJbiBkZXZlbG9wbWVudCwgZXJyb3IgdGhlIG5hdmlnYXRpb24gQVBJIHVzYWdlIGluIHJ1bnRpbWUsXG4gICAgICAgICAgICAvLyBzaW5jZSBpdCdzIG5vdCBhbGxvd2VkIHRvIGJlIHVzZWQgaW4gcHJveHkgYXMgaXQncyBvdXRzaWRlIG9mIHJlYWN0IGNvbXBvbmVudCB0cmVlLlxuICAgICAgICAgICAgaWYgKHByb2Nlc3MuZW52Lk5PREVfRU5WICE9PSAncHJvZHVjdGlvbicpIHtcbiAgICAgICAgICAgICAgICBpZiAoaXNOZXh0Um91dGVyRXJyb3IoZXJyKSkge1xuICAgICAgICAgICAgICAgICAgICBlcnIubWVzc2FnZSA9IGBOZXh0LmpzIG5hdmlnYXRpb24gQVBJIGlzIG5vdCBhbGxvd2VkIHRvIGJlIHVzZWQgaW4gJHtpc1Byb3h5ID8gJ1Byb3h5JyA6ICdNaWRkbGV3YXJlJ30uYDtcbiAgICAgICAgICAgICAgICAgICAgdGhyb3cgZXJyO1xuICAgICAgICAgICAgICAgIH1cbiAgICAgICAgICAgIH1cbiAgICAgICAgICAgIGNvbnN0IHJlcSA9IGFyZ3NbMF07XG4gICAgICAgICAgICBjb25zdCB1cmwgPSBuZXcgVVJMKHJlcS51cmwpO1xuICAgICAgICAgICAgY29uc3QgcmVzb3VyY2UgPSB1cmwucGF0aG5hbWUgKyB1cmwuc2VhcmNoO1xuICAgICAgICAgICAgYXdhaXQgZWRnZUluc3RydW1lbnRhdGlvbk9uUmVxdWVzdEVycm9yKGVyciwge1xuICAgICAgICAgICAgICAgIHBhdGg6IHJlc291cmNlLFxuICAgICAgICAgICAgICAgIG1ldGhvZDogcmVxLm1ldGhvZCxcbiAgICAgICAgICAgICAgICBoZWFkZXJzOiBPYmplY3QuZnJvbUVudHJpZXMocmVxLmhlYWRlcnMuZW50cmllcygpKVxuICAgICAgICAgICAgfSwge1xuICAgICAgICAgICAgICAgIHJvdXRlcktpbmQ6ICdQYWdlcyBSb3V0ZXInLFxuICAgICAgICAgICAgICAgIHJvdXRlUGF0aDogJy9wcm94eScsXG4gICAgICAgICAgICAgICAgcm91dGVUeXBlOiAncHJveHknLFxuICAgICAgICAgICAgICAgIHJldmFsaWRhdGVSZWFzb246IHVuZGVmaW5lZFxuICAgICAgICAgICAgfSk7XG4gICAgICAgICAgICB0aHJvdyBlcnI7XG4gICAgICAgIH1cbiAgICB9O1xufVxuY29uc3QgaW50ZXJuYWxIYW5kbGVyID0gYXN5bmMgKG9wdHMpPT57XG4gICAgaWYgKHByb2Nlc3MuZW52Lk5FWFRfUlVOVElNRSAhPT0gJ2VkZ2UnKSB7XG4gICAgICAgIHZhciBfb3B0c19yZXF1ZXN0X3JlcXVlc3RNZXRhLCBfb3B0c19yZXF1ZXN0X3JlcXVlc3RNZXRhMTtcbiAgICAgICAgLy8gVGhpcyBtaXJyb3JzIHdoYXQgYFJvdXRlTW9kdWxlI3ByZXBhcmVgIGRvZXMgZm9yIHJvdXRlc1xuICAgICAgICAvLyBlZGdlIHJ1bnRpbWUgaGFuZGxlcyBsb2FkaW5nIGluc3RydW1lbnRhdGlvbiBhdCB0aGUgZWRnZSBhZGFwdGVyIGxldmVsXG4gICAgICAgIGNvbnN0IHsgam9pbiwgcmVsYXRpdmUgfSA9IHJlcXVpcmUoJ25vZGU6cGF0aCcpO1xuICAgICAgICBjb25zdCB7IGVuc3VyZUluc3RydW1lbnRhdGlvblJlZ2lzdGVyZWQgfSA9IHJlcXVpcmUoXCJuZXh0L2Rpc3Qvc2VydmVyL2xpYi9yb3V0ZXItdXRpbHMvaW5zdHJ1bWVudGF0aW9uLWdsb2JhbHMuZXh0ZXJuYWxcIik7XG4gICAgICAgIGNvbnN0IGFic29sdXRlUHJvamVjdERpciA9IGpvaW4oLyogdHVyYm9wYWNrSWdub3JlOiB0cnVlICovIHByb2Nlc3MuY3dkKCksICgoX29wdHNfcmVxdWVzdF9yZXF1ZXN0TWV0YSA9IG9wdHMucmVxdWVzdC5yZXF1ZXN0TWV0YSkgPT0gbnVsbCA/IHZvaWQgMCA6IF9vcHRzX3JlcXVlc3RfcmVxdWVzdE1ldGEucmVsYXRpdmVQcm9qZWN0RGlyKSB8fCAnJyk7XG4gICAgICAgIGNvbnN0IGFic29sdXRlRGlzdERpciA9IChfb3B0c19yZXF1ZXN0X3JlcXVlc3RNZXRhMSA9IG9wdHMucmVxdWVzdC5yZXF1ZXN0TWV0YSkgPT0gbnVsbCA/IHZvaWQgMCA6IF9vcHRzX3JlcXVlc3RfcmVxdWVzdE1ldGExLmRpc3REaXI7XG4gICAgICAgIGNvbnN0IGRpc3REaXIgPSBhYnNvbHV0ZURpc3REaXIgPyByZWxhdGl2ZShhYnNvbHV0ZVByb2plY3REaXIsIGFic29sdXRlRGlzdERpcikgOiAnLm5leHQnO1xuICAgICAgICBhd2FpdCBlbnN1cmVJbnN0cnVtZW50YXRpb25SZWdpc3RlcmVkKGFic29sdXRlUHJvamVjdERpciwgZGlzdERpcik7XG4gICAgfVxuICAgIHJldHVybiBhZGFwdGVyKHtcbiAgICAgICAgLi4ub3B0cyxcbiAgICAgICAgSW5jcmVtZW50YWxDYWNoZSxcbiAgICAgICAgaW5jcmVtZW50YWxDYWNoZUhhbmRsZXIsXG4gICAgICAgIHBhZ2UsXG4gICAgICAgIGhhbmRsZXI6IGVycm9ySGFuZGxlZEhhbmRsZXIoaGFuZGxlclVzZXJsYW5kKVxuICAgIH0pO1xufTtcbmV4cG9ydCBhc3luYyBmdW5jdGlvbiBoYW5kbGVyKHJlcXVlc3QsIGN0eCkge1xuICAgIGNvbnN0IHJlc3VsdCA9IGF3YWl0IGludGVybmFsSGFuZGxlcih7XG4gICAgICAgIHJlcXVlc3Q6IHtcbiAgICAgICAgICAgIHVybDogcmVxdWVzdC51cmwsXG4gICAgICAgICAgICBtZXRob2Q6IHJlcXVlc3QubWV0aG9kLFxuICAgICAgICAgICAgaGVhZGVyczogdG9Ob2RlT3V0Z29pbmdIdHRwSGVhZGVycyhyZXF1ZXN0LmhlYWRlcnMpLFxuICAgICAgICAgICAgbmV4dENvbmZpZzoge1xuICAgICAgICAgICAgICAgIGJhc2VQYXRoOiBwcm9jZXNzLmVudi5fX05FWFRfQkFTRV9QQVRILFxuICAgICAgICAgICAgICAgIGkxOG46IHByb2Nlc3MuZW52Ll9fTkVYVF9JMThOX0NPTkZJRyxcbiAgICAgICAgICAgICAgICB0cmFpbGluZ1NsYXNoOiBCb29sZWFuKHByb2Nlc3MuZW52Ll9fTkVYVF9UUkFJTElOR19TTEFTSCksXG4gICAgICAgICAgICAgICAgZXhwZXJpbWVudGFsOiB7XG4gICAgICAgICAgICAgICAgICAgIGNhY2hlTGlmZTogcHJvY2Vzcy5lbnYuX19ORVhUX0NBQ0hFX0xJRkUsXG4gICAgICAgICAgICAgICAgICAgIGF1dGhJbnRlcnJ1cHRzOiBCb29sZWFuKHByb2Nlc3MuZW52Ll9fTkVYVF9FWFBFUklNRU5UQUxfQVVUSF9JTlRFUlJVUFRTKSxcbiAgICAgICAgICAgICAgICAgICAgY2xpZW50UGFyYW1QYXJzaW5nT3JpZ2luczogcHJvY2Vzcy5lbnYuX19ORVhUX0NMSUVOVF9QQVJBTV9QQVJTSU5HX09SSUdJTlNcbiAgICAgICAgICAgICAgICB9XG4gICAgICAgICAgICB9LFxuICAgICAgICAgICAgcGFnZToge1xuICAgICAgICAgICAgICAgIG5hbWU6IHBhZ2VcbiAgICAgICAgICAgIH0sXG4gICAgICAgICAgICBib2R5OiByZXF1ZXN0Lm1ldGhvZCAhPT0gJ0dFVCcgJiYgcmVxdWVzdC5tZXRob2QgIT09ICdIRUFEJyA/IHJlcXVlc3QuYm9keSA/PyB1bmRlZmluZWQgOiB1bmRlZmluZWQsXG4gICAgICAgICAgICB3YWl0VW50aWw6IGN0eC53YWl0VW50aWwsXG4gICAgICAgICAgICByZXF1ZXN0TWV0YTogY3R4LnJlcXVlc3RNZXRhLFxuICAgICAgICAgICAgc2lnbmFsOiBjdHguc2lnbmFsIHx8IG5ldyBBYm9ydENvbnRyb2xsZXIoKS5zaWduYWxcbiAgICAgICAgfVxuICAgIH0pO1xuICAgIGN0eC53YWl0VW50aWwgPT0gbnVsbCA/IHZvaWQgMCA6IGN0eC53YWl0VW50aWwuY2FsbChjdHgsIHJlc3VsdC53YWl0VW50aWwpO1xuICAgIHJldHVybiByZXN1bHQucmVzcG9uc2U7XG59XG4vLyBiYWNrd2FyZHMgY29tcGF0IGZvciBub24tYWRhcHRlciBzZXR1cHNcbmV4cG9ydCBkZWZhdWx0IGludGVybmFsSGFuZGxlcjtcblxuLy8jIHNvdXJjZU1hcHBpbmdVUkw9bWlkZGxld2FyZS5qcy5tYXBcbiJdLCJuYW1lcyI6W10sImlnbm9yZUxpc3QiOltdLCJzb3VyY2VSb290IjoiIn0=\n//# sourceURL=webpack-internal:///(middleware)/./node_modules/next/dist/build/webpack/loaders/next-middleware-loader.js?absolutePagePath=%2FUsers%2Fkartikarora%2FDocuments%2Fpersonal%2Ftraintickets%2Fproxy.ts&page=%2Fproxy&rootDir=%2FUsers%2Fkartikarora%2FDocuments%2Fpersonal%2Ftraintickets&matchers=&preferredRegion=&middlewareConfig=e30%3D!\n',
        );

        /***/
      },

    /***/ "(middleware)/./proxy.ts":
      /*!******************!*\
  !*** ./proxy.ts ***!
  \******************/
      /***/ (
        __unused_webpack_module,
        __webpack_exports__,
        __webpack_require__,
      ) => {
        eval(
          '__webpack_require__.r(__webpack_exports__);\n/* harmony export */ __webpack_require__.d(__webpack_exports__, {\n/* harmony export */   config: () => (/* binding */ config),\n/* harmony export */   proxy: () => (/* binding */ proxy)\n/* harmony export */ });\n/* harmony import */ var next_server__WEBPACK_IMPORTED_MODULE_0__ = __webpack_require__(/*! next/server */ "(middleware)/./node_modules/next/dist/api/server.js");\n/* harmony import */ var _lib_auth0__WEBPACK_IMPORTED_MODULE_1__ = __webpack_require__(/*! ./lib/auth0 */ "(middleware)/./lib/auth0.ts");\n\n\nasync function proxy(request) {\n    const url = request.nextUrl.clone();\n    const host = request.headers.get("host");\n    // 1. WWW redirection to non-WWW\n    if (host && host.startsWith("www.")) {\n        const newHost = host.replace(/^www\\./, "");\n        const protocol = request.headers.get("x-forwarded-proto") || "https";\n        return next_server__WEBPACK_IMPORTED_MODULE_0__.NextResponse.redirect(`${protocol}://${newHost}${url.pathname}${url.search}`, 301);\n    }\n    // 2. Force HTTPS in production / non-dev\n    const isDev = "development" === "development";\n    const proto = request.headers.get("x-forwarded-proto");\n    if (!isDev && proto === "http") {\n        return next_server__WEBPACK_IMPORTED_MODULE_0__.NextResponse.redirect(`https://${host}${url.pathname}${url.search}`, 301);\n    }\n    // Auth0 session handling (/auth/*) and rolling sessions everywhere else.\n    // Skipped until the AUTH0_* env vars are set so local/devboro setups\n    // without Auth0 keep working; credit checks then treat visitors as guests.\n    const authConfigured = Boolean(process.env.AUTH0_DOMAIN) && Boolean(process.env.AUTH0_CLIENT_ID) && Boolean(process.env.AUTH0_CLIENT_SECRET) && Boolean(process.env.AUTH0_SECRET);\n    if (!authConfigured) {\n        const pathname = request.nextUrl.pathname;\n        if (pathname === "/auth/profile") {\n            return new next_server__WEBPACK_IMPORTED_MODULE_0__.NextResponse(null, {\n                status: 204,\n                headers: {\n                    "Cache-Control": "no-store",\n                    "X-Auth0-Configured": "false"\n                }\n            });\n        }\n        if (pathname === "/auth/access-token") {\n            return next_server__WEBPACK_IMPORTED_MODULE_0__.NextResponse.json({\n                error: "unauthorized"\n            }, {\n                status: 401,\n                headers: {\n                    "Cache-Control": "no-store"\n                }\n            });\n        }\n        return next_server__WEBPACK_IMPORTED_MODULE_0__.NextResponse.next();\n    }\n    return (0,_lib_auth0__WEBPACK_IMPORTED_MODULE_1__.getAuth0Client)().middleware(request);\n}\nconst config = {\n    matcher: [\n        /*\n     * Match all request paths except for the ones starting with:\n     * - api (API routes)\n     * - _next/static (static files)\n     * - _next/image (image optimization files)\n     * - favicon.ico (favicon file)\n     * - sitemap.xml, robots.txt, and similar files\n     */ "/((?!api|_next/static|_next/image|favicon.ico|robots.txt|sitemap.xml|.*\\\\.png$).*)"\n    ]\n};\n//# sourceURL=[module]\n//# sourceMappingURL=data:application/json;charset=utf-8;base64,eyJ2ZXJzaW9uIjozLCJmaWxlIjoiKG1pZGRsZXdhcmUpLy4vcHJveHkudHMiLCJtYXBwaW5ncyI6Ijs7Ozs7OztBQUEyQztBQUVFO0FBRXRDLGVBQWVFLE1BQU1DLE9BQW9CO0lBQzlDLE1BQU1DLE1BQU1ELFFBQVFFLE9BQU8sQ0FBQ0MsS0FBSztJQUNqQyxNQUFNQyxPQUFPSixRQUFRSyxPQUFPLENBQUNDLEdBQUcsQ0FBQztJQUVqQyxnQ0FBZ0M7SUFDaEMsSUFBSUYsUUFBUUEsS0FBS0csVUFBVSxDQUFDLFNBQVM7UUFDbkMsTUFBTUMsVUFBVUosS0FBS0ssT0FBTyxDQUFDLFVBQVU7UUFDdkMsTUFBTUMsV0FBV1YsUUFBUUssT0FBTyxDQUFDQyxHQUFHLENBQUMsd0JBQXdCO1FBQzdELE9BQU9ULHFEQUFZQSxDQUFDYyxRQUFRLENBQzFCLEdBQUdELFNBQVMsR0FBRyxFQUFFRixVQUFVUCxJQUFJVyxRQUFRLEdBQUdYLElBQUlZLE1BQU0sRUFBRSxFQUN0RDtJQUVKO0lBRUEseUNBQXlDO0lBQ3pDLE1BQU1DLFFBQVFDLGtCQUF5QjtJQUN2QyxNQUFNQyxRQUFRaEIsUUFBUUssT0FBTyxDQUFDQyxHQUFHLENBQUM7SUFDbEMsSUFBSSxDQUFDUSxTQUFTRSxVQUFVLFFBQVE7UUFDOUIsT0FBT25CLHFEQUFZQSxDQUFDYyxRQUFRLENBQzFCLENBQUMsUUFBUSxFQUFFUCxPQUFPSCxJQUFJVyxRQUFRLEdBQUdYLElBQUlZLE1BQU0sRUFBRSxFQUM3QztJQUVKO0lBRUEseUVBQXlFO0lBQ3pFLHFFQUFxRTtJQUNyRSwyRUFBMkU7SUFDM0UsTUFBTUksaUJBQ0pDLFFBQVFILFFBQVFJLEdBQUcsQ0FBQ0MsWUFBWSxLQUNoQ0YsUUFBUUgsUUFBUUksR0FBRyxDQUFDRSxlQUFlLEtBQ25DSCxRQUFRSCxRQUFRSSxHQUFHLENBQUNHLG1CQUFtQixLQUN2Q0osUUFBUUgsUUFBUUksR0FBRyxDQUFDSSxZQUFZO0lBQ2xDLElBQUksQ0FBQ04sZ0JBQWdCO1FBQ25CLE1BQU1MLFdBQVdaLFFBQVFFLE9BQU8sQ0FBQ1UsUUFBUTtRQUN6QyxJQUFJQSxhQUFhLGlCQUFpQjtZQUNoQyxPQUFPLElBQUlmLHFEQUFZQSxDQUFDLE1BQU07Z0JBQzVCMkIsUUFBUTtnQkFDUm5CLFNBQVM7b0JBQ1AsaUJBQWlCO29CQUNqQixzQkFBc0I7Z0JBQ3hCO1lBQ0Y7UUFDRjtRQUNBLElBQUlPLGFBQWEsc0JBQXNCO1lBQ3JDLE9BQU9mLHFEQUFZQSxDQUFDNEIsSUFBSSxDQUN0QjtnQkFBRUMsT0FBTztZQUFlLEdBQ3hCO2dCQUFFRixRQUFRO2dCQUFLbkIsU0FBUztvQkFBRSxpQkFBaUI7Z0JBQVc7WUFBRTtRQUU1RDtRQUNBLE9BQU9SLHFEQUFZQSxDQUFDOEIsSUFBSTtJQUMxQjtJQUNBLE9BQU83QiwwREFBY0EsR0FBRzhCLFVBQVUsQ0FBQzVCO0FBQ3JDO0FBRU8sTUFBTTZCLFNBQVM7SUFDcEJDLFNBQVM7UUFDUDs7Ozs7OztLQU9DLEdBQ0Q7S0FDRDtBQUNILEVBQUUiLCJzb3VyY2VzIjpbIi9Vc2Vycy9rYXJ0aWthcm9yYS9Eb2N1bWVudHMvcGVyc29uYWwvdHJhaW50aWNrZXRzL3Byb3h5LnRzIl0sInNvdXJjZXNDb250ZW50IjpbImltcG9ydCB7IE5leHRSZXNwb25zZSB9IGZyb20gXCJuZXh0L3NlcnZlclwiO1xuaW1wb3J0IHR5cGUgeyBOZXh0UmVxdWVzdCB9IGZyb20gXCJuZXh0L3NlcnZlclwiO1xuaW1wb3J0IHsgZ2V0QXV0aDBDbGllbnQgfSBmcm9tIFwiLi9saWIvYXV0aDBcIjtcblxuZXhwb3J0IGFzeW5jIGZ1bmN0aW9uIHByb3h5KHJlcXVlc3Q6IE5leHRSZXF1ZXN0KSB7XG4gIGNvbnN0IHVybCA9IHJlcXVlc3QubmV4dFVybC5jbG9uZSgpO1xuICBjb25zdCBob3N0ID0gcmVxdWVzdC5oZWFkZXJzLmdldChcImhvc3RcIik7XG5cbiAgLy8gMS4gV1dXIHJlZGlyZWN0aW9uIHRvIG5vbi1XV1dcbiAgaWYgKGhvc3QgJiYgaG9zdC5zdGFydHNXaXRoKFwid3d3LlwiKSkge1xuICAgIGNvbnN0IG5ld0hvc3QgPSBob3N0LnJlcGxhY2UoL153d3dcXC4vLCBcIlwiKTtcbiAgICBjb25zdCBwcm90b2NvbCA9IHJlcXVlc3QuaGVhZGVycy5nZXQoXCJ4LWZvcndhcmRlZC1wcm90b1wiKSB8fCBcImh0dHBzXCI7XG4gICAgcmV0dXJuIE5leHRSZXNwb25zZS5yZWRpcmVjdChcbiAgICAgIGAke3Byb3RvY29sfTovLyR7bmV3SG9zdH0ke3VybC5wYXRobmFtZX0ke3VybC5zZWFyY2h9YCxcbiAgICAgIDMwMSxcbiAgICApO1xuICB9XG5cbiAgLy8gMi4gRm9yY2UgSFRUUFMgaW4gcHJvZHVjdGlvbiAvIG5vbi1kZXZcbiAgY29uc3QgaXNEZXYgPSBwcm9jZXNzLmVudi5OT0RFX0VOViA9PT0gXCJkZXZlbG9wbWVudFwiO1xuICBjb25zdCBwcm90byA9IHJlcXVlc3QuaGVhZGVycy5nZXQoXCJ4LWZvcndhcmRlZC1wcm90b1wiKTtcbiAgaWYgKCFpc0RldiAmJiBwcm90byA9PT0gXCJodHRwXCIpIHtcbiAgICByZXR1cm4gTmV4dFJlc3BvbnNlLnJlZGlyZWN0KFxuICAgICAgYGh0dHBzOi8vJHtob3N0fSR7dXJsLnBhdGhuYW1lfSR7dXJsLnNlYXJjaH1gLFxuICAgICAgMzAxLFxuICAgICk7XG4gIH1cblxuICAvLyBBdXRoMCBzZXNzaW9uIGhhbmRsaW5nICgvYXV0aC8qKSBhbmQgcm9sbGluZyBzZXNzaW9ucyBldmVyeXdoZXJlIGVsc2UuXG4gIC8vIFNraXBwZWQgdW50aWwgdGhlIEFVVEgwXyogZW52IHZhcnMgYXJlIHNldCBzbyBsb2NhbC9kZXZib3JvIHNldHVwc1xuICAvLyB3aXRob3V0IEF1dGgwIGtlZXAgd29ya2luZzsgY3JlZGl0IGNoZWNrcyB0aGVuIHRyZWF0IHZpc2l0b3JzIGFzIGd1ZXN0cy5cbiAgY29uc3QgYXV0aENvbmZpZ3VyZWQgPVxuICAgIEJvb2xlYW4ocHJvY2Vzcy5lbnYuQVVUSDBfRE9NQUlOKSAmJlxuICAgIEJvb2xlYW4ocHJvY2Vzcy5lbnYuQVVUSDBfQ0xJRU5UX0lEKSAmJlxuICAgIEJvb2xlYW4ocHJvY2Vzcy5lbnYuQVVUSDBfQ0xJRU5UX1NFQ1JFVCkgJiZcbiAgICBCb29sZWFuKHByb2Nlc3MuZW52LkFVVEgwX1NFQ1JFVCk7XG4gIGlmICghYXV0aENvbmZpZ3VyZWQpIHtcbiAgICBjb25zdCBwYXRobmFtZSA9IHJlcXVlc3QubmV4dFVybC5wYXRobmFtZTtcbiAgICBpZiAocGF0aG5hbWUgPT09IFwiL2F1dGgvcHJvZmlsZVwiKSB7XG4gICAgICByZXR1cm4gbmV3IE5leHRSZXNwb25zZShudWxsLCB7XG4gICAgICAgIHN0YXR1czogMjA0LFxuICAgICAgICBoZWFkZXJzOiB7XG4gICAgICAgICAgXCJDYWNoZS1Db250cm9sXCI6IFwibm8tc3RvcmVcIixcbiAgICAgICAgICBcIlgtQXV0aDAtQ29uZmlndXJlZFwiOiBcImZhbHNlXCIsXG4gICAgICAgIH0sXG4gICAgICB9KTtcbiAgICB9XG4gICAgaWYgKHBhdGhuYW1lID09PSBcIi9hdXRoL2FjY2Vzcy10b2tlblwiKSB7XG4gICAgICByZXR1cm4gTmV4dFJlc3BvbnNlLmpzb24oXG4gICAgICAgIHsgZXJyb3I6IFwidW5hdXRob3JpemVkXCIgfSxcbiAgICAgICAgeyBzdGF0dXM6IDQwMSwgaGVhZGVyczogeyBcIkNhY2hlLUNvbnRyb2xcIjogXCJuby1zdG9yZVwiIH0gfSxcbiAgICAgICk7XG4gICAgfVxuICAgIHJldHVybiBOZXh0UmVzcG9uc2UubmV4dCgpO1xuICB9XG4gIHJldHVybiBnZXRBdXRoMENsaWVudCgpLm1pZGRsZXdhcmUocmVxdWVzdCk7XG59XG5cbmV4cG9ydCBjb25zdCBjb25maWcgPSB7XG4gIG1hdGNoZXI6IFtcbiAgICAvKlxuICAgICAqIE1hdGNoIGFsbCByZXF1ZXN0IHBhdGhzIGV4Y2VwdCBmb3IgdGhlIG9uZXMgc3RhcnRpbmcgd2l0aDpcbiAgICAgKiAtIGFwaSAoQVBJIHJvdXRlcylcbiAgICAgKiAtIF9uZXh0L3N0YXRpYyAoc3RhdGljIGZpbGVzKVxuICAgICAqIC0gX25leHQvaW1hZ2UgKGltYWdlIG9wdGltaXphdGlvbiBmaWxlcylcbiAgICAgKiAtIGZhdmljb24uaWNvIChmYXZpY29uIGZpbGUpXG4gICAgICogLSBzaXRlbWFwLnhtbCwgcm9ib3RzLnR4dCwgYW5kIHNpbWlsYXIgZmlsZXNcbiAgICAgKi9cbiAgICBcIi8oKD8hYXBpfF9uZXh0L3N0YXRpY3xfbmV4dC9pbWFnZXxmYXZpY29uLmljb3xyb2JvdHMudHh0fHNpdGVtYXAueG1sfC4qXFxcXC5wbmckKS4qKVwiLFxuICBdLFxufTtcbiJdLCJuYW1lcyI6WyJOZXh0UmVzcG9uc2UiLCJnZXRBdXRoMENsaWVudCIsInByb3h5IiwicmVxdWVzdCIsInVybCIsIm5leHRVcmwiLCJjbG9uZSIsImhvc3QiLCJoZWFkZXJzIiwiZ2V0Iiwic3RhcnRzV2l0aCIsIm5ld0hvc3QiLCJyZXBsYWNlIiwicHJvdG9jb2wiLCJyZWRpcmVjdCIsInBhdGhuYW1lIiwic2VhcmNoIiwiaXNEZXYiLCJwcm9jZXNzIiwicHJvdG8iLCJhdXRoQ29uZmlndXJlZCIsIkJvb2xlYW4iLCJlbnYiLCJBVVRIMF9ET01BSU4iLCJBVVRIMF9DTElFTlRfSUQiLCJBVVRIMF9DTElFTlRfU0VDUkVUIiwiQVVUSDBfU0VDUkVUIiwic3RhdHVzIiwianNvbiIsImVycm9yIiwibmV4dCIsIm1pZGRsZXdhcmUiLCJjb25maWciLCJtYXRjaGVyIl0sImlnbm9yZUxpc3QiOltdLCJzb3VyY2VSb290IjoiIn0=\n//# sourceURL=webpack-internal:///(middleware)/./proxy.ts\n',
        );

        /***/
      },

    /***/ "../app-render/action-async-storage.external":
      /*!*******************************************************************************!*\
  !*** external "next/dist/server/app-render/action-async-storage.external.js" ***!
  \*******************************************************************************/
      /***/ (module) => {
        module.exports = require("next/dist/server/app-render/action-async-storage.external.js");

        /***/
      },

    /***/ "../app-render/after-task-async-storage.external":
      /*!***********************************************************************************!*\
  !*** external "next/dist/server/app-render/after-task-async-storage.external.js" ***!
  \***********************************************************************************/
      /***/ (module) => {
        module.exports = require("next/dist/server/app-render/after-task-async-storage.external.js");

        /***/
      },

    /***/ "../app-render/work-async-storage.external":
      /*!*****************************************************************************!*\
  !*** external "next/dist/server/app-render/work-async-storage.external.js" ***!
  \*****************************************************************************/
      /***/ (module) => {
        module.exports = require("next/dist/server/app-render/work-async-storage.external.js");

        /***/
      },

    /***/ "../app-render/work-unit-async-storage.external":
      /*!**********************************************************************************!*\
  !*** external "next/dist/server/app-render/work-unit-async-storage.external.js" ***!
  \**********************************************************************************/
      /***/ (module) => {
        module.exports = require("next/dist/server/app-render/work-unit-async-storage.external.js");

        /***/
      },

    /***/ "./memory-cache.external":
      /*!**********************************************************************************!*\
  !*** external "next/dist/server/lib/incremental-cache/memory-cache.external.js" ***!
  \**********************************************************************************/
      /***/ (module) => {
        module.exports = require("next/dist/server/lib/incremental-cache/memory-cache.external.js");

        /***/
      },

    /***/ "./runtime-reacts.external":
      /*!**************************************************************!*\
  !*** external "next/dist/server/runtime-reacts.external.js" ***!
  \**************************************************************/
      /***/ (module) => {
        module.exports = require("next/dist/server/runtime-reacts.external.js");

        /***/
      },

    /***/ "./shared-cache-controls.external":
      /*!*******************************************************************************************!*\
  !*** external "next/dist/server/lib/incremental-cache/shared-cache-controls.external.js" ***!
  \*******************************************************************************************/
      /***/ (module) => {
        module.exports = require("next/dist/server/lib/incremental-cache/shared-cache-controls.external.js");

        /***/
      },

    /***/ "./tags-manifest.external":
      /*!***********************************************************************************!*\
  !*** external "next/dist/server/lib/incremental-cache/tags-manifest.external.js" ***!
  \***********************************************************************************/
      /***/ (module) => {
        module.exports = require("next/dist/server/lib/incremental-cache/tags-manifest.external.js");

        /***/
      },

    /***/ crypto:
      /*!*************************!*\
  !*** external "crypto" ***!
  \*************************/
      /***/ (module) => {
        module.exports = require("crypto");

        /***/
      },

    /***/ "next/dist/build/adapter/setup-node-env.external":
      /*!******************************************************************!*\
  !*** external "next/dist/build/adapter/setup-node-env.external" ***!
  \******************************************************************/
      /***/ (module) => {
        module.exports = require("next/dist/build/adapter/setup-node-env.external");

        /***/
      },

    /***/ "next/dist/compiled/next-server/app-page.runtime.dev.js":
      /*!*************************************************************************!*\
  !*** external "next/dist/compiled/next-server/app-page.runtime.dev.js" ***!
  \*************************************************************************/
      /***/ (module) => {
        module.exports = require("next/dist/compiled/next-server/app-page.runtime.dev.js");

        /***/
      },

    /***/ "next/dist/server/lib/router-utils/instrumentation-globals.external":
      /*!*************************************************************************************!*\
  !*** external "next/dist/server/lib/router-utils/instrumentation-globals.external" ***!
  \*************************************************************************************/
      /***/ (module) => {
        module.exports = require("next/dist/server/lib/router-utils/instrumentation-globals.external");

        /***/
      },

    /***/ "node:async_hooks":
      /*!***********************************!*\
  !*** external "node:async_hooks" ***!
  \***********************************/
      /***/ (module) => {
        module.exports = require("node:async_hooks");

        /***/
      },

    /***/ "node:path":
      /*!****************************!*\
  !*** external "node:path" ***!
  \****************************/
      /***/ (module) => {
        module.exports = require("node:path");

        /***/
      },

    /***/ path:
      /*!***********************!*\
  !*** external "path" ***!
  \***********************/
      /***/ (module) => {
        module.exports = require("path");

        /***/
      },
  };
  // load runtime
  var __webpack_require__ = require("./webpack-runtime.js");
  __webpack_require__.C(exports);
  var __webpack_exec__ = (moduleId) =>
    __webpack_require__((__webpack_require__.s = moduleId));
  var __webpack_exports__ = __webpack_require__.X(
    0,
    [
      "vendor-chunks/next",
      "vendor-chunks/@auth0",
      "vendor-chunks/@opentelemetry",
      "vendor-chunks/@swc",
      "vendor-chunks/jose",
      "vendor-chunks/@panva",
      "vendor-chunks/openid-client",
      "vendor-chunks/oauth4webapi",
      "vendor-chunks/@edge-runtime",
    ],
    () =>
      __webpack_exec__(
        "(middleware)/./node_modules/next/dist/build/webpack/loaders/next-middleware-loader.js?absolutePagePath=%2FUsers%2Fkartikarora%2FDocuments%2Fpersonal%2Ftraintickets%2Fproxy.ts&page=%2Fproxy&rootDir=%2FUsers%2Fkartikarora%2FDocuments%2Fpersonal%2Ftraintickets&matchers=&preferredRegion=&middlewareConfig=e30%3D!",
      ),
  );
  module.exports = __webpack_exports__;
})();
