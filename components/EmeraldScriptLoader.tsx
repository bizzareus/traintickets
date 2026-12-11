/**
 * Loads Emerald (emrld.ltd) ad/monetization script in <head> on every page.
 * Rendered as a standard HTML script so it is present in the initial SSR HTML.
 */
export function EmeraldScriptLoader() {
  return (
    <script
      async
      src="https://emrld.ltd/NjEzNDkx.js?t=613491"
      data-cmp-ab="2"
    />
  );
}
