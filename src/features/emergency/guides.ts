export const guides = [
  {
    id: "cpr",
    sections: [
      "emergency.guides.cpr.position",
      "emergency.guides.cpr.rhythm",
      "emergency.guides.cpr.defibrillator",
    ],
    call: "107",
    source: "Ministerio de Salud",
    url: "https://www.argentina.gob.ar/salud/primerosauxilios/rcp/adultos",
  },
  {
    id: "infantCpr",
    sections: [
      "emergency.guides.infantCpr.press",
      "emergency.guides.infantCpr.breathe",
      "emergency.guides.infantCpr.aed",
    ],
    call: "107",
    source: "American Heart Association",
    url: "https://cpr.heart.org/en/resuscitation-science/cpr-and-ecc-guidelines/pediatric-basic-life-support",
  },
  {
    id: "childCpr",
    sections: [
      "emergency.guides.childCpr.press",
      "emergency.guides.childCpr.breathe",
      "emergency.guides.childCpr.aed",
    ],
    call: "107",
    source: "American Heart Association",
    url: "https://cpr.heart.org/en/resuscitation-science/cpr-and-ecc-guidelines/pediatric-basic-life-support",
  },
  {
    id: "choking",
    sections: [
      "emergency.guides.choking.blows",
      "emergency.guides.choking.thrusts",
      "emergency.guides.choking.collapse",
    ],
    call: "107",
    source: "American Red Cross",
    url: "https://guidelines.redcross.org/guidelines-database/foreign-body-airway-obstruction/",
  },
  {
    id: "infant",
    sections: [
      "emergency.guides.infant.support",
      "emergency.guides.infant.thrusts",
      "emergency.guides.infant.collapse",
    ],
    call: "107",
    source: "American Heart Association",
    url: "https://cpr.heart.org/en/resuscitation-science/cpr-and-ecc-guidelines/pediatric-basic-life-support",
  },
  {
    id: "bleeding",
    sections: [
      "emergency.guides.bleeding.locate",
      "emergency.guides.bleeding.pressure",
      "emergency.guides.bleeding.monitor",
    ],
    call: "107",
    source: "American Red Cross",
    url: "https://www.redcross.org/take-a-class/resources/learn-first-aid/bleeding-life-threatening-external",
  },
  {
    id: "burns",
    sections: [
      "emergency.guides.burns.cool",
      "emergency.guides.burns.cover",
      "emergency.guides.burns.urgent",
    ],
    call: "107",
    source: "NHS",
    url: "https://www.nhs.uk/conditions/burns-and-scalds/",
  },
  {
    id: "water",
    sections: [
      "emergency.guides.water.clarify",
      "emergency.guides.water.boil",
      "emergency.guides.water.disinfect",
      "emergency.guides.water.store",
    ],
    call: null,
    source: "Ministerio de Salud",
    url: "https://www.argentina.gob.ar/sites/default/files/2025/01/ben_757_se_20_vf.pdf#page=105",
  },
  {
    id: "gas",
    sections: [
      "emergency.guides.gas.exit",
      "emergency.guides.gas.call",
      "emergency.guides.gas.return",
    ],
    call: "100",
    source: "Camuzzi",
    url: "https://www.camuzzigas.com/seguridad/manual-de-emergencia/",
  },
  {
    id: "outage",
    sections: [
      "emergency.guides.outage.power",
      "emergency.guides.outage.generator",
      "emergency.guides.outage.food",
    ],
    call: "107",
    source: "CDC",
    url: "https://www.cdc.gov/natural-disasters/response/what-to-do-protect-yourself-during-a-power-outage.html",
  },
  {
    id: "poisoning",
    sections: [
      "emergency.guides.poisoning.call",
      "emergency.guides.poisoning.wait",
    ],
    call: "107",
    source: "Hospital Posadas",
    url: "https://www.argentina.gob.ar/salud/hospital-nacional-posadas/intoxicaciones",
  },
  {
    id: "carbonMonoxide",
    sections: [
      "emergency.guides.carbonMonoxide.report",
      "emergency.guides.carbonMonoxide.care",
    ],
    call: "107",
    source: "Ministerio de Salud",
    url: "https://www.argentina.gob.ar/node/91339",
  },
  {
    id: "stroke",
    sections: [
      "emergency.guides.stroke.signs",
      "emergency.guides.stroke.time",
      "emergency.guides.stroke.wait",
    ],
    call: "107",
    source: "Ministerio de Salud",
    url: "https://www.argentina.gob.ar/salud/programa-nacional-para-el-diagnostico-y-tratamiento-del-accidente-cerebrovascular-pronac-acv-0",
  },
  {
    id: "seizure",
    sections: [
      "emergency.guides.seizure.protect",
      "emergency.guides.seizure.urgent",
      "emergency.guides.seizure.after",
    ],
    call: "107",
    source: "CDC",
    url: "https://www.cdc.gov/epilepsy/first-aid-for-seizures/index.html",
  },
] as const;

export type Guide = (typeof guides)[number];

export function guideHref(id: Guide["id"]) {
  return `/emergencias/guia?id=${id}`;
}
