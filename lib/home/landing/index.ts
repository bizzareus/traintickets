import type { HomeLang } from "../home-langs";
import type { HomeLandingCopy } from "../home-landing-types";
import { bnLanding } from "./bn";
import { enLanding } from "./en";
import { hiLanding } from "./hi";
import { mlLanding } from "./ml";
import { mrLanding } from "./mr";
import { taLanding } from "./ta";
import { teLanding } from "./te";

export const HOME_LANDING_COPY: Record<HomeLang, HomeLandingCopy> = {
  en: enLanding,
  hi: hiLanding,
  mr: mrLanding,
  bn: bnLanding,
  ta: taLanding,
  te: teLanding,
  ml: mlLanding,
};
