/* Loutris browser-safe Supabase configuration. */
(function (global) {
  "use strict";
  var runtime = global.LOUTRIS_RUNTIME_CONFIG || {};
  var legacy = global.LOUTRIS_SUPABASE || {};
  global.LOUTRIS_SUPABASE = {
    url: runtime.SUPABASE_URL || runtime.url || legacy.url || "",
    publishableKey: runtime.SUPABASE_PUBLISHABLE_KEY || runtime.publishableKey || legacy.publishableKey || ""
  };
})(window);
