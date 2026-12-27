import test from "node:test";
import assert from "node:assert/strict";
import { trackAdvertClicked, trackAdvertImpression } from "./track";
import {
  getAdvertHref,
  MAKEMYTRIP_ADVERT,
  MAKEMYTRIP_HOTELS_HREF,
} from "@/components/ads/SideAdvert";

test("MakeMyTrip hotel advert keeps the GoPaisa destination URL", () => {
  assert.equal(
    MAKEMYTRIP_HOTELS_HREF,
    "https://www.gopaisa.com/go2store/id/639?utm_retailer=makemytrip-hotels-coupons-offers-on-booking-today&utm_category=getcashback&wetype=Retailer%20Cashback%20Rate&wecaption=Get%20Cashback",
  );
  assert.equal(MAKEMYTRIP_ADVERT.imageSrc, "/advert-makemytrip.jpg");
  assert.equal(
    MAKEMYTRIP_ADVERT.mobileImageSrc,
    "/advert-makemytrip-mobile.jpg",
  );
  assert.equal(MAKEMYTRIP_ADVERT.aspectClassName, "aspect-[1/3]");
  assert.equal(MAKEMYTRIP_ADVERT.mobileAspectClassName, "aspect-[4/1]");
  assert.equal(MAKEMYTRIP_ADVERT.imageWidth, 440);
  assert.equal(MAKEMYTRIP_ADVERT.imageHeight, 1320);
  assert.equal(MAKEMYTRIP_ADVERT.mobileImageWidth, 1600);
  assert.equal(MAKEMYTRIP_ADVERT.mobileImageHeight, 400);
});

test("getAdvertHref builds destination URL with default UTM parameters", () => {
  const href = getAdvertHref();
  assert.equal(
    href,
    "https://nariofficial.co/collection/velvet?utm_source=lastberth&utm_medium=external_website_homepage&utm_campaign=velvet",
  );
});

test("getAdvertHref customizes UTM medium for food menu and chart times", () => {
  const foodHref = getAdvertHref({ utmMedium: "external_website_food_menu" });
  assert.equal(
    foodHref,
    "https://nariofficial.co/collection/velvet?utm_source=lastberth&utm_medium=external_website_food_menu&utm_campaign=velvet",
  );

  const chartHref = getAdvertHref({
    utmMedium: "external_website_chart_times",
  });
  assert.equal(
    chartHref,
    "https://nariofficial.co/collection/velvet?utm_source=lastberth&utm_medium=external_website_chart_times&utm_campaign=velvet",
  );
});

test("trackAdvertClicked runs cleanly without error", () => {
  assert.doesNotThrow(() => {
    trackAdvertClicked({
      link: "https://nariofficial.co/collection/velvet?utm_source=lastberth&utm_medium=external_website_food_menu&utm_campaign=velvet",
      page: "/irctc-train-food-menu/irctc-tejas-express-82902",
      format: "vertical",
      utmMedium: "external_website_food_menu",
    });
  });
});

test("trackAdvertImpression runs cleanly without error", () => {
  assert.doesNotThrow(() => {
    trackAdvertImpression({
      link: "https://nariofficial.co/collection/velvet?utm_source=lastberth&utm_medium=external_website_food_menu&utm_campaign=velvet",
      page: "/irctc-train-food-menu/irctc-tejas-express-82902",
      format: "vertical",
      utmMedium: "external_website_food_menu",
    });
  });
});
