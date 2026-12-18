// Curated claim patterns with authoritative sources.
// Verdicts are SUGGESTIONS. A human reviewer must confirm each one before any
// letter or report can be drafted. Keep sources to primary guidance, regulators,
// systematic reviews or pivotal trials. Add a `checked` date when you verify a URL.
//
// verdict: 'false' | 'misleading' | 'unproven'

export const KB_VERSION = '2026-12-17';

export const CLAIMS_KB = [
  {
    id: 'statins-harmful',
    topic: 'Statins',
    title: 'Statins are poison / do more harm than good / nobody needs them',
    patterns: [
      /statins?\b[^.!?\n]{0,80}\b(poison|toxic|dangerous|harmful|scam|useless|do(es)?n'?t work|more harm|kill)/i,
      /\b(stop|quit|ditch|never take|get off)\b[^.!?\n]{0,30}\bstatins?\b/i,
      /\bstatins?\b[^.!?\n]{0,40}\b(cause|causing)\b[^.!?\n]{0,30}\b(dementia|alzheimer|cancer|heart failure)/i
    ],
    verdict: 'misleading',
    summary: 'In randomized trials and meta-analyses, statins lower major vascular events in proportion to the LDL-C reduction. Most muscle symptoms attributed to statins also occur on placebo (nocebo effect). USPSTF recommends statins for primary prevention in defined adults aged 40 to 75 years.',
    sources: [
      { label: 'USPSTF: Statin Use for the Primary Prevention of CVD in Adults (Grade B/C)', org: 'USPSTF', date: '2022-08', url: 'https://www.uspreventiveservicestaskforce.org/uspstf/recommendation/statin-use-in-adults-preventive-medication' },
      { label: 'Collins R et al. Interpretation of the evidence for the efficacy and safety of statin therapy. Lancet 2016;388:2532-61', org: 'Lancet', date: '2016-11', url: 'https://doi.org/10.1016/S0140-6736(16)31357-5' },
      { label: 'Wood FA et al. N-of-1 trial of a statin, placebo, or no treatment (SAMSON). NEJM 2020;383:2182-4', org: 'NEJM', date: '2020-11', url: 'https://doi.org/10.1056/NEJMc2031173' }
    ]
  },
  {
    id: 'ldl-myth',
    topic: 'Cholesterol',
    title: 'LDL cholesterol does not cause heart disease ("cholesterol myth")',
    patterns: [
      /\b(ldl|cholesterol)\b[^.!?\n]{0,60}\b(myth|hoax|lie|scam|doesn'?t cause|does not cause|isn'?t the cause|is not the cause|has nothing to do)/i,
      /\b(high|higher)\s+(ldl|cholesterol)\b[^.!?\n]{0,40}\b(protective|good for you|healthy|longer life)/i,
      /\bcholesterol\s+(myth|hoax|lie|scam)\b/i
    ],
    verdict: 'false',
    summary: 'Genetic, epidemiologic and randomized-trial evidence consistently shows that LDL and other apoB-containing lipoproteins cause atherosclerotic cardiovascular disease, and that lowering them lowers events.',
    sources: [
      { label: 'Ference BA et al. LDL causes ASCVD: EAS Consensus Statement. Eur Heart J 2017;38:2459-72', org: 'European Atherosclerosis Society', date: '2017-08', url: 'https://doi.org/10.1093/eurheartj/ehx144' }
    ]
  },
  {
    id: 'supplement-disease-claim',
    topic: 'Supplements',
    title: 'Supplement claimed to cure, treat, reverse or prevent a disease',
    patterns: [
      /\b(cures?|treats?|reverses?|reversing|heals?|eliminates?|dissolves?|unclogs?|clears?)\b[^.!?\n]{0,50}\b(cancer|diabetes|heart disease|plaque|arter(y|ies)|clogged|hypertension|high blood pressure|alzheimer'?s|dementia|autism|arthritis|covid|infection|depression|anxiety|adhd|thyroid|autoimmune|kidney disease|fatty liver)/i,
      /\b(cancer|diabetes|heart disease|plaque|hypertension|alzheimer'?s|dementia)\b[^.!?\n]{0,30}\b(cured|reversed|gone|healed)\b/i
    ],
    verdict: 'misleading',
    summary: 'Under DSHEA a dietary supplement may make structure/function claims but may not claim to diagnose, treat, cure, mitigate or prevent a disease; such a claim makes the product an unapproved drug. The FTC also requires competent and reliable scientific evidence (generally randomized controlled trials) for health claims.',
    sources: [
      { label: '21 CFR 101.93(g): definition of disease claims for dietary supplements', org: 'eCFR', date: 'current', url: 'https://www.ecfr.gov/current/title-21/chapter-I/subchapter-B/part-101/subpart-F/section-101.93' },
      { label: 'FTC Health Products Compliance Guidance', org: 'FTC', date: '2022-12', url: 'https://www.ftc.gov/business-guidance/resources/health-products-compliance-guidance' },
      { label: 'FDA Health Fraud Scams', org: 'FDA', date: 'current', url: 'https://www.fda.gov/consumers/health-fraud-scams' }
    ]
  },
  {
    id: 'fda-approved-supplement',
    topic: 'Supplements',
    title: 'Supplement described as "FDA approved"',
    patterns: [/\bfda[- ]?(approved|certified|registered and approved)\b/i],
    requiresContext: /\b(supplement|capsule|gumm(y|ies)|powder|tincture|blend|formula|vitamin|herbal|extract)\b/i,
    verdict: 'misleading',
    summary: 'FDA does not approve dietary supplements for safety or effectiveness before marketing. Facility registration is not approval.',
    sources: [
      { label: 'FDA: Information for Consumers on Using Dietary Supplements', org: 'FDA', date: 'current', url: 'https://www.fda.gov/food/dietary-supplements/information-consumers-using-dietary-supplements' }
    ]
  },
  {
    id: 'chelation-arteries',
    topic: 'Chelation',
    title: 'Chelation clears arteries / treats coronary disease',
    patterns: [/\bchelat(ion|e|ing)\b[^.!?\n]{0,60}\b(arter|plaque|heart|clog|cardio|calcium)/i, /\bedta\b[^.!?\n]{0,60}\b(arter|plaque|heart|clog)/i],
    verdict: 'misleading',
    summary: 'TACT2 (2024), a large NIH-funded randomized trial in post-MI patients with diabetes, found no reduction in cardiovascular events with EDTA chelation. FDA has warned companies marketing OTC chelation products for unapproved uses.',
    sources: [
      { label: 'NCCIH: Chelation therapy did not reduce CVD events (TACT2 results)', org: 'NIH/NCCIH', date: '2024', url: 'https://www.nccih.nih.gov/research/research-results/in-a-large-multicenter-trial-chelation-therapy-did-not-reduce-cardiovascular-disease-events-in-patients-with-diabetes-and-a-history-of-heart-attack' },
      { label: 'ACC: Trial to Assess Chelation Therapy 2 (TACT2) summary', org: 'ACC', date: '2024-04', url: 'https://www.acc.org/latest-in-cardiology/clinical-trials/2024/04/05/04/40/tact2' }
    ]
  },
  {
    id: 'bp-meds-unnecessary',
    topic: 'Hypertension',
    title: 'Blood pressure medication is unnecessary / product replaces BP meds',
    patterns: [
      /\b(stop|quit|ditch|throw away|get off|replace|no more)\b[^.!?\n]{0,40}\b(blood pressure|bp|hypertension)\s*(meds|medications?|pills|drugs)/i,
      /\b(blood pressure|bp)\s*(meds|medications?|pills|drugs)\b[^.!?\n]{0,40}\b(poison|unnecessary|useless|scam|don'?t need)/i
    ],
    verdict: 'misleading',
    summary: 'The 2025 AHA/ACC multisociety guideline recommends antihypertensive medication, alongside lifestyle change, for defined BP thresholds and risk levels to reduce cardiovascular events. Encouraging people to stop prescribed therapy without clinician input is unsupported.',
    sources: [
      { label: '2025 AHA/ACC/multisociety Guideline for the Prevention, Detection, Evaluation and Management of High Blood Pressure in Adults (PubMed)', org: 'AHA/ACC', date: '2025-08', url: 'https://pubmed.ncbi.nlm.nih.gov/40811497/' },
      { label: 'AHA: Top Things to Know, 2025 High BP Guideline', org: 'AHA', date: '2025-08', url: 'https://professional.heart.org/en/science-news/2025-high-blood-pressure-guideline' }
    ]
  },
  {
    id: 'seed-oils-heart',
    topic: 'Diet',
    title: 'Seed / vegetable oils cause heart disease',
    patterns: [/\b(seed|vegetable|canola|soybean)\s*oils?\b[^.!?\n]{0,60}\b(toxic|poison|cause|causing|inflamm|heart disease|heart attack|cancer)/i],
    verdict: 'unproven',
    summary: 'Replacing saturated fat with polyunsaturated fat (the main fat in most seed oils) is associated with lower cardiovascular risk in trials and cohorts. Evidence does not support the claim that seed oils cause heart disease.',
    sources: [
      { label: 'Sacks FM et al. Dietary Fats and Cardiovascular Disease: AHA Presidential Advisory. Circulation 2017;136:e1-e23', org: 'AHA', date: '2017-06', url: 'https://doi.org/10.1161/CIR.0000000000000510' },
      { label: 'Hooper L et al. Reduction in saturated fat intake for cardiovascular disease. Cochrane 2020', org: 'Cochrane', date: '2020-08', url: 'https://doi.org/10.1002/14651858.CD011737.pub3' }
    ]
  },
  {
    id: 'vaccines-autism',
    topic: 'Vaccines',
    title: 'Vaccines (MMR) cause autism',
    patterns: [/\b(vaccines?|vaccinations?|mmr|jabs?|shots?)\b[^.!?\n]{0,50}\b(cause|causes|causing|linked to|leads? to|trigger)\b[^.!?\n]{0,20}\bautism/i, /\bautism\b[^.!?\n]{0,40}\b(from|caused by)\b[^.!?\n]{0,20}\b(vaccines?|mmr|jabs?|shots?)/i],
    exclude: /\b(do not|don'?t|does not|doesn'?t|did not|no link|not linked|never|no evidence|myth that|debunked)\b/i,
    verdict: 'false',
    summary: 'Large cohort studies and systematic reviews find no association between MMR vaccination and autism.',
    sources: [
      { label: 'Hviid A et al. Measles, Mumps, Rubella Vaccination and Autism: a nationwide cohort study. Ann Intern Med 2019;170:513-20', org: 'Ann Intern Med', date: '2019-04', url: 'https://doi.org/10.7326/M18-2101' },
      { label: 'Di Pietrantonj C et al. Vaccines for measles, mumps, rubella, and varicella in children. Cochrane 2020', org: 'Cochrane', date: '2020-04', url: 'https://doi.org/10.1002/14651858.CD004407.pub4' }
    ]
  },
  {
    id: 'ivermectin-covid',
    topic: 'COVID-19',
    title: 'Ivermectin treats or prevents COVID-19',
    patterns: [/\bivermectin\b[^.!?\n]{0,60}\b(cure|treat|prevent|works|covid|corona|virus)/i],
    exclude: /\b(does not|doesn'?t|did not|didn'?t|no benefit|not effective|failed to)\b/i,
    verdict: 'false',
    summary: 'Large randomized trials (TOGETHER, ACTIV-6) found ivermectin did not improve COVID-19 outcomes. FDA has not authorized or approved it for COVID-19.',
    sources: [
      { label: 'Reis G et al. Effect of early treatment with ivermectin among patients with Covid-19 (TOGETHER). NEJM 2022;386:1721-31', org: 'NEJM', date: '2022-05', url: 'https://doi.org/10.1056/NEJMoa2115869' },
      { label: 'Naggie S et al. Effect of ivermectin vs placebo on time to sustained recovery in outpatients with mild to moderate COVID-19 (ACTIV-6). JAMA 2022;328:1595-1603', org: 'JAMA', date: '2022-10', url: 'https://doi.org/10.1001/jama.2022.18590' }
    ]
  },
  {
    id: 'detox-cleanse',
    topic: 'Detox',
    title: 'Detox / cleanse products remove "toxins"',
    patterns: [/\b(detox|cleanse|flush)\b[^.!?\n]{0,60}\b(toxins?|liver|kidneys?|parasites?|heavy metals|colon|lymph)/i, /\b(promotes?|supports?|aids?|boosts?)\s+(natural\s+)?detox(ification)?\b/i],
    verdict: 'unproven',
    summary: 'There is no compelling research that detox or cleanse programs remove toxins or improve health; some products have caused harm. The FTC and FDA have acted against companies making such claims.',
    sources: [
      { label: 'NCCIH: "Detoxes" and "Cleanses": What You Need To Know', org: 'NIH/NCCIH', date: 'current', url: 'https://www.nccih.nih.gov/health/detoxes-and-cleanses-what-you-need-to-know' }
    ]
  },
  {
    id: 'newborn-vitamin-k',
    topic: 'Newborn care',
    title: 'Newborns do not need the vitamin K shot',
    patterns: [
      /\b(vit(amin)?\.?\s*k|vit k)\b[^.!?\n]{0,80}\b(shot|injection|jab)\b[^.!?\n]{0,80}\b(skip|declin|refus|unnecessary|don'?t need|not needed|toxic|dangerous|harmful|preservative|benzyl|aluminum|optional|oral instead|instead)/i,
      /\b(skip|declin|refus|opt(ed)? out of|said no to)\w*\b[^.!?\n]{0,40}\b(vit(amin)?\.?\s*k)\b/i
    ],
    exclude: /\b(why|important|recommend|protects?|prevents? bleeding)\b[^.!?\n]{0,40}\bvitamin k\b/i,
    verdict: 'false',
    summary: 'The AAP (2022 policy statement) recommends a single intramuscular vitamin K dose for all newborns to prevent vitamin K deficiency bleeding, which can cause brain hemorrhage and death. Oral regimens are less effective, and refusal is rising.',
    sources: [
      { label: 'AAP policy statement: Newborns require vitamin K shortly after birth', org: 'American Academy of Pediatrics', date: '2022-02', url: 'https://www.aap.org/en/news-room/news-releases/aap/2022/american-academy-of-pediatrics-policy-statement-newborns-require-vitamin-k-shortly-after-birth-to-prevent-bleeding-disease/' },
      { label: 'About Vitamin K Deficiency Bleeding', org: 'CDC', date: 'current', url: 'https://www.cdc.gov/vitamin-k-deficiency/about/index.html' }
    ]
  },
  {
    id: 'homeopathic-flu',
    topic: 'Colds and flu',
    title: 'A homeopathic remedy (e.g. Oscillococcinum) prevents or shortens the flu',
    patterns: [
      /\b(oscillo\w*|homeopathic|homoeopathic)\b[^.!?\n]{0,100}\b(flu|influenza|cold|sick|virus|symptoms?)\b/i,
      /\b(flu|influenza)\b[^.!?\n]{0,60}\b(oscillo\w*|boiron)\b/i
    ],
    exclude: /\b(no evidence|doesn'?t work|does not work|placebo)\b/i,
    verdict: 'unproven',
    summary: 'A Cochrane review (2015, 6 trials) found no evidence that Oscillococcinum prevents influenza-like illness, and the treatment evidence was low quality with no clinically meaningful benefit shown. The FTC (2016) holds OTC homeopathic health claims to the same competent and reliable scientific evidence standard as other health claims.',
    sources: [
      { label: 'Homoeopathic Oscillococcinum for preventing and treating influenza and influenza-like illness (CD001957)', org: 'Cochrane', date: '2015-01', url: 'https://pubmed.ncbi.nlm.nih.gov/25629583/' },
      { label: 'Enforcement Policy Statement on Marketing Claims for OTC Homeopathic Drugs', org: 'FTC', date: '2016-11', url: 'https://www.ftc.gov/system/files/documents/public_statements/996984/p114505_otc_homeopathic_drug_enforcement_policy_statement.pdf' }
    ]
  },
  {
    id: 'mms-bleach',
    topic: 'Dangerous products',
    title: 'Chlorine dioxide / "Miracle Mineral Solution" treats disease',
    patterns: [/\b(chlorine dioxide|miracle mineral|mms\b|cds protocol)/i],
    verdict: 'false',
    summary: 'Chlorine dioxide products sold as "MMS" are bleach when mixed as directed. FDA warns they can cause serious harm and are not approved to treat any disease.',
    sources: [
      { label: 'FDA Health Fraud Scams (chlorine dioxide / MMS warnings)', org: 'FDA', date: 'current', url: 'https://www.fda.gov/consumers/health-fraud-scams' }
    ]
  },
  {
    id: 'compounded-glp1',
    topic: 'GLP-1',
    title: 'Compounded or "research" GLP-1 marketed as the same as approved drugs',
    patterns: [
      /\b(compounded|generic|research[- ]grade|peptide)\b[^.!?\n]{0,40}\b(semaglutide|tirzepatide|retatrutide|glp-?1)/i,
      /\b(semaglutide|tirzepatide|retatrutide|glp-?1)\b[^.!?\n]{0,40}\b(same as|just like|identical to)\b[^.!?\n]{0,20}\b(ozempic|wegovy|mounjaro|zepbound)/i,
      /\b(nature'?s ozempic|natural ozempic|herbal ozempic)\b/i
    ],
    verdict: 'misleading',
    summary: 'FDA does not review compounded or "research use" GLP-1 products for safety, effectiveness or quality, and has received adverse-event reports, including dosing errors. Supplements marketed as a "natural Ozempic" are not equivalent to approved GLP-1 receptor agonists.',
    sources: [
      { label: "FDA's Concerns with Unapproved GLP-1 Drugs Used for Weight Loss", org: 'FDA', date: '2025-09', url: 'https://www.fda.gov/drugs/postmarket-drug-safety-information-patients-and-providers/fdas-concerns-unapproved-glp-1-drugs-used-weight-loss' }
    ]
  },
  {
    id: 'raw-milk',
    topic: 'Food safety',
    title: 'Raw milk is safer or cures illness',
    patterns: [/\braw milk\b[^.!?\n]{0,60}\b(cure|heal|safe|safer|immun|allerg|asthma|better|healthier)/i],
    verdict: 'false',
    summary: 'Raw milk can carry Salmonella, E. coli, Listeria and other pathogens. Pasteurization does not meaningfully reduce nutritional value, and raw milk does not treat disease.',
    sources: [
      { label: 'FDA: Food Safety and Raw Milk', org: 'FDA', date: 'current', url: 'https://www.fda.gov/food/buy-store-serve-safe-food/food-safety-and-raw-milk' }
    ]
  }
];

// Generic regulatory signals, independent of topic.
export const SIGNALS = [
  { id: 'clinically-proven', label: '"Clinically proven / doctor recommended" with no study cited', pattern: /\b(clinically proven|clinically shown|scientifically proven|doctor[- ]recommended|backed by science)\b/i },
  { id: 'guaranteed', label: 'Guaranteed or absolute result', pattern: /\b(guaranteed|100% (effective|natural cure)|works for everyone|no side effects)\b/i },
  { id: 'doctors-hide', label: '"What doctors / Big Pharma don\'t want you to know"', pattern: /\b(doctors|big pharma|they)\b[^.!?\n]{0,30}\b(don'?t want you to know|are hiding|won'?t tell you)/i }
];

export const VERDICT_LABELS = {
  false: 'False',
  misleading: 'Misleading',
  unproven: 'Unproven',
  ok: 'Not a problem'
};
