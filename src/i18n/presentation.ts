import {language,translate} from './locale';
type Props=Record<string,unknown>;
const descriptive=new Set(['title','alt','placeholder','aria-label','aria-description','aria-valuetext','aria-roledescription','label']);
function localizeChildren(value:unknown):unknown{
 if(typeof value==='string')return translate(value);
 if(Array.isArray(value))return value.map(localizeChildren);
 return value;
}
// Only host-element presentation props are localized. Component props, keys,
// stored values, event handlers, geometry, test IDs, file paths and URLs stay English.
export function localizeProps(type:unknown,props:unknown):unknown{
 if(language!=='pl'||typeof type!=='string'||!props||typeof props!=='object')return props;
 const source=props as Props;if(source['data-no-translate']!==undefined)return props;const output={...source};
 // An option without a value uses its original text as its submission value.
 if(type==='option'&&source.value===undefined&&typeof source.children==='string')output.value=source.children;
 for(const key of descriptive){if(typeof source[key]==='string')output[key]=translate(source[key] as string)}
 if('children' in source&&type!=='script'&&type!=='style'&&type!=='textarea')output.children=localizeChildren(source.children);
 return output;
}
