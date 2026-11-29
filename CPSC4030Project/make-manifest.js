// Run once from the repository root: node make-manifest.js
const fs=require('node:fs');
const lines=['MDA-MB-231','U87','HEK293T','MCF10A'];
const files=lines.flatMap(line=>fs.readdirSync(`GT/${line}`).filter(name=>/\.csv$/i.test(name)).sort().map(name=>`GT/${line}/${name}`));
fs.writeFileSync('data-files.json',JSON.stringify(files,null,2)+'\n');
console.log(`Listed ${files.length} CSV files.`);
