// Simple script to convert remaining arrow function maps to for loops
const fs = require('fs');

const filePath = 'src/admin/admin.repository.ts';
let content = fs.readFileSync(filePath, 'utf8');

// Convert a specific map callback
function convertMap(content, propName, arrayName, paramName) {
  const regex = new RegExp(`${propName}:\\s+${arrayName}\\.map\\(\\s*\\(\\s*${paramName}\\s*\\)\\s*=>\\s*\\(`, 'g');
  
  let result = '';
  let lastIndex = 0;
  let match;
  
  while ((match = regex.exec(content)) !== null) {
    const startPos = match.index;
    
    // Find the matching })) for this map
    let braceCount = 0;
    let inString = false;
    let stringChar = '';
    let endPos = -1;
    
    for (let i = match.index + match[0].length; i < content.length; i++) {
      const char = content[i];
      const prevChar = content[i - 1];
      
      if (!inString && (char === '"' || char === "'" || char === '`')) {
        inString = true;
        stringChar = char;
      } else if (inString && char === stringChar && prevChar !== '\\') {
        inString = false;
      } else if (!inString) {
        if (char === '{') braceCount++;
        else if (char === '}') {
          braceCount--;
          if (braceCount === 0) {
            if (content.slice(i + 1, i + 5) === '}))') {
              endPos = i + 5;
              break;
            }
          }
        }
      }
    }
    
    if (endPos === -1) {
      console.error(`Could not find end for ${propName}`);
      break;
    }
    
    const mapCode = content.slice(match.index, endPos);
    
    // Extract the return object
    const returnMatch = mapCode.match(/return\\s+(\\{[\\s\\S]*?\\});/);
    if (!returnMatch) {
      console.error(`Could not find return for ${propName}`);
      break;
    }
    
    const returnObj = returnMatch[1];
    
    const replacement = `${propName}: (function () {
      const result = [];
      for (const ${paramName} of ${arrayName}) {
        result.push(${returnObj});
      }
      return result;
    })(),`;
    
    content = content.slice(0, match.index) + replacement + content.slice(endPos);
    // Reset regex lastIndex
    regex.lastIndex = 0;
  }
  
  return content;
}

const mapsToConvert = [
  { prop: 'customers', array: 'customers', param: 'c' },
  { prop: 'groups', array: 'groups', param: 'g' },
  { prop: 'services', array: 'services', param: 's' },
  { prop: 'domains', array: 'domains', param: 'd' },
  { prop: 'vps', array: 'vpsList', param: 'v' },
  { prop: 'emails', array: 'emails', param: 'e' },
  { prop: 'sslCerts', array: 'sslCerts', param: 's' },
  { prop: 'backups', array: 'backups', param: 'b' },
  { prop: 'orders', array: 'orders', param: 'o' },
  { prop: 'invoices', array: 'invoices', param: 'i' },
  { prop: 'verifications', array: 'verifications', param: 'v' },
  { prop: 'transactions', array: 'transactions', param: 't' },
  { prop: 'refunds', array: 'refunds', param: 'r' },
];

for (const m of mapsToConvert) {
  content = convertMap(content, m.prop, m.array, m.param);
}

fs.writeFileSync(filePath, content);
console.log('Done converting maps');
