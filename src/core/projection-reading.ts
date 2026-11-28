// Page numbers refer to the PDF viewer (the cover is page 1).
const pages: Record<string, number> = {
  "abdomen-ap-supine": 2,
  "pelvis-ap": 28,
  "cspine-ap": 7,
  "cspine-lateral": 7,
  "cspine-odontoid": 7,
  "facial-om": 12,
  "tspine-ap": 40,
  "tspine-lateral": 40,
  "shoulder-ap": 35,
  "humerus-ap": 20,
  "humerus-lateral": 20,
  "forearm-ap": 16,
  "forearm-lateral": 16,
  "hip-ap": 19,
  "femur-ap": 14,
  "femur-lateral": 14,
  "tibfib-ap": 41,
  "tibfib-lateral": 41,
  "ankle-ap": 4,
  "ankle-mortise": 4
};

export function dartmouthReferencePage(page: number) {
 return `https://geiselmed.dartmouth.edu/radiology/wp-content/uploads/sites/47/2025/12/DX-Protocol-2025-Updated.pdf#page=${page}`;
}

export function projectionReading(id: string) {
 if (id === 'facial-om30') return {
  publisher: 'Islamic University of Najaf',
  url: 'https://iunajaf.edu.iq/Gradual/Publicationoflectures/uploadsPdf/16-17-Radiographic%20anatomy%20---16-17-2022.pdf%20-%202023.04.15%20-%2009.00.55am.pdf',
  section: 'Occipito Mental 30° (OM30) View',
 };
 const page = pages[id];
 if (!page) return undefined;
 return {
  publisher: 'Dartmouth Hitchcock Radiology',
  url: dartmouthReferencePage(page),
  section: `illustrated projection guide, PDF page ${page}`,
 };
}
