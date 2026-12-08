import normalFilms from './real-radiograph-manifest.json';
import {pathologyImage} from './pathology-images';

export const DISTAL_RADIUS_CASE_ID='distal-radius-fracture';
const normal=normalFilms['wrist-lateral'];
const wrist=pathologyImage(DISTAL_RADIUS_CASE_ID);
if(!wrist)throw new Error('Distal radius teaching reference missing');

type CaseImage={
 title:string;src:string;alt:string;author:string;sourceUrl:string;licence:string;licenceUrl:string;
 width:number;height:number;crop:{x:number;y:number;width:number;height:number};
 cue:{x:number;y:number;label:string};note:string;
};

export const DISTAL_RADIUS_COMPARISON:readonly CaseImage[]=[
 {
  title:'A · Normal lateral wrist',src:'/clinical-reference/wrist-lateral.jpg',
  alt:'Normal lateral wrist radiograph; the distal forearm is below the carpal bones.',
  author:normal.author,sourceUrl:normal.sourceUrl,licence:normal.licence,licenceUrl:'https://creativecommons.org/publicdomain/zero/1.0/',
  width:559,height:1756,crop:{x:35,y:225,width:490,height:735},
  cue:{x:61,y:65,label:'Distal radius'},note:'Display cropped to the wrist.',
 },
 {
  title:'B · Teaching case, lateral view',src:wrist.src,
  alt:'Centre lateral view from the published wrist series, with the original circle still visible.',
  author:wrist.author,sourceUrl:wrist.sourceUrl,licence:wrist.licence,licenceUrl:wrist.licenceUrl,
  width:wrist.width,height:wrist.height,crop:{x:1380,y:750,width:1050,height:1575},
  cue:{x:54,y:53,label:'Cortical break and tilt'},note:'Display shows the centre lateral view; the source circle is unchanged.',
 },
];

export const DISTAL_RADIUS_QUESTION={
 prompt:'The lateral image suggests dorsal tilt. Before comparing the tilt with a follow-up lateral, what should you check first?',
 options:[
  {id:'brightness',label:'That the two radiographs have the same brightness.',correct:false,feedback:'Brightness changes how the image looks, but it cannot bring a rotated wrist into a true lateral projection.'},
  {id:'rotation',label:'That the wrist is comparably positioned in both lateral images.',correct:true,feedback:'Forearm rotation can change the measured tilt even when the fracture has not moved. Check the lateral positioning before calling a change in alignment.'},
  {id:'circle',label:'That the teaching circle looks the same size on both images.',correct:false,feedback:'The publisher’s circle draws attention to an area. It is not a scale, a positioning landmark or evidence of a change in tilt.'},
 ],
 reference:{title:'Jensen et al.: effect of forearm rotation on measured distal radial tilt',url:'https://pubmed.ncbi.nlm.nih.gov/35415563/'},
};
