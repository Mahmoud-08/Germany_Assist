import type { UniversityType } from '../generated/prisma/client';
import { institutionKind } from './institution-kind';

// GM-69: every university in the database on 2026-12-16 (150 names, DAAD type first), with the
// group the rules give it. The owner approved this split, including the 14 unknowns. When a rule
// changes, this table shows exactly which school moves.
const ALL_UNIVERSITIES = {
  research_university: [
    ['university', 'Bauhaus-Universität Weimar'],
    ['university', 'Bielefeld University'],
    ['university', 'Catholic University of Eichstätt-Ingolstadt'],
    ['university', 'Charité - Universitätsmedizin Berlin'],
    ['university', 'Europa-Universität Flensburg'],
    ['university', 'FAU Erlangen-Nürnberg'],
    ['university', 'Freie Universität Berlin'],
    ['university', 'Friedrich Schiller University Jena'],
    ['university', 'Goethe University Frankfurt'],
    ['university', 'HafenCity University Hamburg'],
    ['university', 'Heidelberg University'],
    ['university', 'Heinrich Heine University Düsseldorf'],
    ['university', 'Humboldt-Universität zu Berlin'],
    ['university', 'Johannes Gutenberg University Mainz'],
    ['university', 'Julius-Maximilians-Universität Würzburg'],
    ['university', 'Justus Liebig University Giessen'],
    ['university', 'Kiel University'],
    ['university', 'Leibniz University Hannover'],
    ['university', 'Leipzig University'],
    ['university', 'Leuphana University Lüneburg'],
    ['university', 'Ludwig-Maximilians-Universität München'],
    ['university', 'Marburg University'],
    ['university', 'Osnabrück University'],
    ['university', 'Otto von Guericke University Magdeburg'],
    ['university', 'Paderborn University'],
    ['university', 'RPTU University Kaiserslautern-Landau'],
    ['university', 'Ruhr-Universität Bochum'],
    ['university', 'Saarland University'],
    ['university', 'Trier University'],
    ['university', 'Ulm University'],
    ['university', 'Universität zu Lübeck'],
    ['university', 'University of Augsburg'],
    ['university', 'University of Bamberg'],
    ['university', 'University of Bayreuth'],
    ['university', 'University of Bonn'],
    ['university', 'University of Bremen'],
    ['university', 'University of Cologne'],
    ['university', 'University of Duisburg-Essen'],
    ['university', 'University of Freiburg'],
    ['university', 'University of Göttingen'],
    ['university', 'University of Hamburg'],
    ['university', 'University of Hildesheim'],
    ['university', 'University of Hohenheim'],
    ['university', 'University of Kassel'],
    ['university', 'University of Koblenz'],
    ['university', 'University of Konstanz'],
    ['university', 'University of Münster'],
    ['university', 'University of Oldenburg'],
    ['university', 'University of Passau'],
    ['university', 'University of Potsdam'],
    ['university', 'University of Regensburg'],
    ['university', 'University of Rostock'],
    ['university', 'University of Siegen'],
    ['university', 'University of Stuttgart'],
    ['university', 'University of Tübingen'],
  ],
  technical_university: [
    ['university', 'Brandenburg University of Technology Cottbus-Senftenberg'],
    ['university', 'Chemnitz University of Technology'],
    ['university', 'Dresden University of Technology'],
    ['university', 'Hamburg University of Technology'],
    ['university', 'Karlsruhe Institute of Technology'],
    ['university', 'RWTH Aachen University'],
    ['university', 'Technical University of Darmstadt'],
    ['university', 'Technical University of Munich'],
    ['university', 'Technische Universität Berlin'],
    ['university', 'Technische Universität Braunschweig'],
    ['university', 'Technische Universität Ilmenau'],
    ['university', 'TU Bergakademie Freiberg'],
    ['university', 'TU Dortmund University'],
    ['university', 'University of Technology Nuremberg'],
  ],
  unknown: [
    ['university', 'Frankfurt School of Finance & Management'],
    ['university', 'Hertie School'],
    ['applied_sciences', 'Aalen University'],
    ['applied_sciences', 'Albstadt-Sigmaringen University'],
    [
      'applied_sciences',
      'Bavarian University of Business and Technology (HDBW)',
    ],
    ['applied_sciences', 'Dresden International University'],
    ['applied_sciences', 'Eberswalde University for Sustainable Development'],
    ['applied_sciences', 'Furtwangen University'],
    ['applied_sciences', 'International School of Management (ISM)'],
    ['applied_sciences', 'Kühne Logistics University'],
    ['applied_sciences', 'Nürtingen-Geislingen University'],
    ['applied_sciences', 'SRH University'],
    ['unknown', 'Detmold University of Music'],
    ['research_institute', 'Max Planck Institute for the Science of Light'],
  ],
  applied_sciences: [
    ['applied_sciences', 'Anhalt University of Applied Sciences'],
    ['applied_sciences', 'Ansbach University of Applied Sciences'],
    ['applied_sciences', 'bbw Hochschule - University of Applied Sciences'],
    ['applied_sciences', 'Berliner Hochschule für Technik'],
    ['applied_sciences', 'Bingen University of Applied Sciences'],
    ['applied_sciences', 'Bochum University of Applied Sciences'],
    ['applied_sciences', 'Bremen University of Applied Sciences'],
    ['applied_sciences', 'Bremerhaven University of Applied Sciences'],
    ['applied_sciences', 'Coburg University of Applied Sciences and Arts'],
    ['applied_sciences', 'Darmstadt University of Applied Sciences'],
    ['applied_sciences', 'Dortmund University of Applied Sciences and Arts'],
    ['applied_sciences', 'Esslingen University of Applied Sciences'],
    ['applied_sciences', 'Fachhochschule Wedel University of Applied Sciences'],
    ['applied_sciences', 'FH Münster University of Applied Sciences'],
    ['applied_sciences', 'Flensburg University of Applied Sciences'],
    ['applied_sciences', 'Frankfurt University of Applied Sciences'],
    ['applied_sciences', 'Fulda University of Applied Sciences'],
    ['applied_sciences', 'Hamburg University of Applied Sciences'],
    ['applied_sciences', 'Hamm-Lippstadt University of Applied Sciences'],
    ['applied_sciences', 'Harz University of Applied Sciences'],
    ['applied_sciences', 'Heilbronn University of Applied Sciences'],
    [
      'applied_sciences',
      'Hochschule Bielefeld – University of Applied Sciences and Arts (HSBI)',
    ],
    ['applied_sciences', 'Hochschule Bonn-Rhein-Sieg'],
    [
      'applied_sciences',
      'Hochschule Fresenius - University of Applied Sciences',
    ],
    ['applied_sciences', 'Hochschule München University of Applied Sciences'],
    [
      'applied_sciences',
      'Hochschule Wismar - University of Applied Sciences, Technology, Business and Design',
    ],
    ['applied_sciences', 'Hof University of Applied Sciences'],
    ['applied_sciences', 'HTW Berlin University of Applied Sciences'],
    ['applied_sciences', 'HWR Berlin (Berlin School of Economics and Law)'],
    ['applied_sciences', 'Kaiserslautern University of Applied Sciences'],
    ['applied_sciences', 'Karlsruhe University of Applied Sciences'],
    ['applied_sciences', 'Kempten University of Applied Sciences'],
    ['applied_sciences', 'Kiel University of Applied Sciences'],
    ['applied_sciences', 'Landshut University of Applied Sciences'],
    ['applied_sciences', 'Magdeburg-Stendal University of Applied Sciences'],
    ['applied_sciences', 'Merseburg University of Applied Sciences'],
    ['applied_sciences', 'Neubrandenburg University of Applied Sciences'],
    ['applied_sciences', 'Neu-Ulm University of Applied Sciences'],
    ['applied_sciences', 'Nordhausen University of Applied Sciences'],
    ['applied_sciences', 'Offenburg University of Applied Sciences'],
    ['applied_sciences', 'Osnabrück University of Applied Sciences'],
    [
      'applied_sciences',
      'Ostfalia University of Applied Sciences - Hochschule Braunschweig/Wolfenbüttel',
    ],
    ['applied_sciences', 'OWL University of Applied Sciences and Arts'],
    ['applied_sciences', 'RheinMain University of Applied Sciences'],
    ['applied_sciences', 'Rhine-Waal University of Applied Sciences'],
    ['applied_sciences', 'South Westphalia University of Applied Sciences'],
    ['applied_sciences', 'Stralsund University of Applied Sciences'],
    ['applied_sciences', 'Trier University of Applied Sciences'],
    ['applied_sciences', 'Ulm University of Applied Sciences'],
    ['applied_sciences', 'University of Applied Sciences Emden/Leer'],
    ['applied_sciences', 'University of Applied Sciences Erfurt'],
    ['applied_sciences', 'University of Applied Sciences Jena'],
    [
      'applied_sciences',
      'University of Applied Sciences Ravensburg-Weingarten',
    ],
    [
      'applied_sciences',
      'Weihenstephan-Triesdorf University of Applied Sciences',
    ],
  ],
  technische_hochschule: [
    ['applied_sciences', 'Deggendorf Institute of Technology'],
    [
      'applied_sciences',
      'Ostbayerische Technische Hochschule Amberg-Weiden (OTH)',
    ],
    ['applied_sciences', 'OTH Regensburg'],
    ['applied_sciences', 'Rosenheim Technical University of Applied Sciences'],
    ['applied_sciences', 'Stuttgart Technical University of Applied Sciences'],
    ['applied_sciences', 'Technical University of Applied Sciences Augsburg'],
    ['applied_sciences', 'Technical University of Applied Sciences Wildau'],
    [
      'applied_sciences',
      'Technical University of Applied Sciences Würzburg-Schweinfurt (THWS)',
    ],
    ['applied_sciences', 'Technische Hochschule Ingolstadt'],
    [
      'applied_sciences',
      'Technische Hochschule Köln - University of Applied Sciences',
    ],
    ['applied_sciences', 'Technische Hochschule Lübeck'],
    [
      'applied_sciences',
      'Technische Hochschule Mittelhessen University of Applied Sciences',
    ],
    ['applied_sciences', 'Technische Hochschule Nürnberg Georg Simon Ohm'],
  ],
} as const;

describe('institutionKind', () => {
  for (const [kind, rows] of Object.entries(ALL_UNIVERSITIES)) {
    const table = rows as ReadonlyArray<readonly [UniversityType, string]>;
    it.each(table)(`%s "%s" is ${kind}`, (type, name) => {
      expect(institutionKind(type, name)).toBe(kind);
    });
  }

  it('never moves a school across DAAD type', () => {
    // A TH-looking name that DAAD calls a university stays a university group, and back.
    expect(institutionKind('university', 'Technische Hochschule X')).not.toBe(
      'technische_hochschule',
    );
    expect(
      institutionKind('applied_sciences', 'Technische Universität X'),
    ).not.toBe('technical_university');
  });

  it('finds dual universities', () => {
    expect(
      institutionKind('applied_sciences', 'Duale Hochschule Baden-Württemberg'),
    ).toBe('dual');
    expect(institutionKind('applied_sciences', 'DHBW Stuttgart')).toBe('dual');
  });

  it('reads German spellings too', () => {
    expect(institutionKind('applied_sciences', 'Fachhochschule Kiel')).toBe(
      'applied_sciences',
    );
    expect(institutionKind('university', 'Universität Stuttgart')).toBe(
      'research_university',
    );
  });

  it('does not take a lowercase "th" or "tu" for an abbreviation', () => {
    expect(institutionKind('applied_sciences', 'Some th College')).toBe(
      'unknown',
    );
  });

  it('gives research institutes and art schools no group', () => {
    expect(institutionKind('research_institute', 'Fraunhofer Institute')).toBe(
      'unknown',
    );
    expect(institutionKind('unknown', 'Technical University of X')).toBe(
      'unknown',
    );
  });
});
