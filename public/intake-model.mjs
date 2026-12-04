import {readSections} from './graph.mjs';
export function intakeFields(project){
 const {sections}=readSections(project.files[project.entry]);
 return (sections.Intake||[]).filter(line=>!line.startsWith('source:')).map(line=>{const m=line.match(/^([A-Za-z_]\w*):\s*(integer|number|text|boolean)$/);if(!m)throw Error('Unsupported Intake declaration: '+line);return {name:m[1],type:m[2]};});
}
export function accepts(type,v){return type==='integer'?Number.isSafeInteger(v):type==='number'?typeof v==='number'&&Number.isFinite(v):type==='text'?typeof v==='string':type==='boolean'?typeof v==='boolean':false;}
export function selectValue(data,pointer=''){
 if(typeof pointer!=='string'||(pointer!==''&&!pointer.startsWith('/'))||pointer.length>512)throw Error('Use a JSON pointer such as /stock/available');
 let v=data;for(const part of pointer===''?[]:pointer.slice(1).split('/')){if(/~(?![01])/.test(part))throw Error('Invalid JSON pointer');const key=part.replace(/~1/g,'/').replace(/~0/g,'~');if(v===null||typeof v!=='object'||!Object.hasOwn(v,key))throw Error('Source field not found: '+pointer);v=v[key];}return v;
}
export function parseCSV(text){
 // RFC-style quoted fields, including escaped quotes and embedded newlines.
 const rows=[];let row=[],field='',quoted=false,closed=false;
 for(let i=0;i<text.length;i++){const c=text[i];if(quoted){if(c==='"'){if(text[i+1]==='"'){field+='"';i++;}else{quoted=false;closed=true;}}else field+=c;continue;}
 if(c===','||c==='\n'||c==='\r'){row.push(field);field='';closed=false;if(c!==','){if(c==='\r'&&text[i+1]==='\n')i++;rows.push(row);row=[];}continue;}
 if(closed)throw Error('Unexpected character after quoted CSV field');if(c==='"'){if(field)throw Error('Unexpected quote in CSV');quoted=true;}else field+=c;}
 if(quoted)throw Error('Unclosed CSV quote');if(field||row.length||closed){row.push(field);rows.push(row);}const headers=rows.shift();if(!headers||headers.some(h=>!h)||new Set(headers).size!==headers.length)throw Error('CSV requires unique nonempty headers');
 return rows.filter(r=>r.length!==1||r[0]!=='').map(r=>{if(r.length!==headers.length)throw Error('CSV row length mismatch');return Object.fromEntries(headers.map((h,i)=>[h,r[i]]));});
}
export function convert(value,mode='strict'){if(mode==='strict')return value;if(mode==='number'){if(typeof value!=='string'||!/^[-+]?(?:\d+(?:\.\d*)?|\.\d+)(?:[eE][-+]?\d+)?$/.test(value.trim()))throw Error('Not numeric text');const n=Number(value);if(!Number.isFinite(n))throw Error('Nonfinite number');return n;}if(mode==='boolean'){if(value==='true')return true;if(value==='false')return false;throw Error('Expected true or false text');}throw Error('Unknown conversion');}
