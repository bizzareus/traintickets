import test from "node:test";
import assert from "node:assert/strict";
import {
  DEFAULT_SIDE_ADVERT_CREATIVE,
  parseSideAdvertCreatives,
  pickSideAdvertCreative,
  SIDE_ADVERT_PICK_STORAGE_KEY,
  type SideAdvertCreative,
} from "./side-advert-creatives";

const CREATIVE_A: SideAdvertCreative = {
  ...DEFAULT_SIDE_ADVERT_CREATIVE,
  id: "a",
  href: "https://example.com/a",
};

const CREATIVE_B: SideAdvertCreative = {
  ...DEFAULT_SIDE_ADVERT_CREATIVE,
  id: "b",
  href: "https://example.com/b",
  imageSrc: "https://cdn.example.com/b-vertical.jpg",
  mobileImageSrc: "https://cdn.example.com/b-mobile.jpg",
};

function installSessionStorage() {
  const store = new Map<string, string>();
  const mockWindow = {
    sessionStorage: {
      getItem: (key: string) => store.get(key) ?? null,
      setItem: (key: string, value: string) => {
        store.set(key, value);
      },
      removeItem: (key: string) => {
        store.delete(key);
      },
    },
  };
  Object.defineProperty(globalThis, "window", {
    value: mockWindow,
    configurable: true,
  });
  return store;
}

test("parseSideAdvertCreatives accepts object or bare array payloads", () => {
  assert.deepEqual(
    parseSideAdvertCreatives({
      creatives: [
        {
          id: "mmt",
          href: "https://example.com/mmt",
          imageSrc: "/advert-makemytrip.jpg",
          mobileImageSrc: "/advert-makemytrip-mobile.jpg",
          imageAlt: "Hotels",
          utmCampaign: "makemytrip_hotels",
        },
      ],
    }),
    [
      {
        id: "mmt",
        href: "https://example.com/mmt",
        imageSrc: "/advert-makemytrip.jpg",
        mobileImageSrc: "/advert-makemytrip-mobile.jpg",
        imageAlt: "Hotels",
        utmCampaign: "makemytrip_hotels",
      },
    ],
  );

  assert.equal(
    parseSideAdvertCreatives([
      {
        id: "mmt",
        href: "https://example.com/mmt",
        imageSrc: "/v.jpg",
        mobileImageSrc: "/m.jpg",
      },
    ])?.[0]?.utmCampaign,
    DEFAULT_SIDE_ADVERT_CREATIVE.utmCampaign,
  );

  assert.equal(parseSideAdvertCreatives(null), null);
  assert.equal(parseSideAdvertCreatives({ creatives: [] }), null);
  assert.equal(
    parseSideAdvertCreatives({
      creatives: [{ id: "bad", imageSrc: "/x.jpg" }],
    }),
    null,
  );
});

test("pickSideAdvertCreative is sticky per session and re-rolls when id disappears", () => {
  const store = installSessionStorage();

  const first = pickSideAdvertCreative([CREATIVE_A, CREATIVE_B], () => 0.9);
  assert.equal(first.id, "b");
  assert.equal(store.get(SIDE_ADVERT_PICK_STORAGE_KEY), "b");

  const again = pickSideAdvertCreative([CREATIVE_A, CREATIVE_B], () => 0);
  assert.equal(again.id, "b");

  const afterRemoval = pickSideAdvertCreative([CREATIVE_A], () => 0);
  assert.equal(afterRemoval.id, "a");
  assert.equal(store.get(SIDE_ADVERT_PICK_STORAGE_KEY), "a");
});
