/** The country guides, in the order the page lists them. One file per country. */
import { australia } from "./australia";
import { usa } from "./usa";
import { newZealand } from "./new-zealand";
import { ireland } from "./ireland";
import { philippines } from "./philippines";
import { japan } from "./japan";
import { canada } from "./canada";
import { uk } from "./uk";
import { romania } from "./romania";
import { singapore } from "./singapore";
import { malaysia } from "./malaysia";
import { vietnam } from "./vietnam";
import { india } from "./india";
import { brazil } from "./brazil";
import { pakistan } from "./pakistan";
import { sriLanka } from "./sri-lanka";
import { germany } from "./germany";

export const COUNTRIES = [
  australia,
  usa,
  newZealand,
  ireland,
  philippines,
  japan,
  canada,
  uk,
  romania,
  singapore,
  malaysia,
  vietnam,
  india,
  brazil,
  pakistan,
  sriLanka,
  germany,
];

export type CountryGuide = (typeof COUNTRIES)[number];
