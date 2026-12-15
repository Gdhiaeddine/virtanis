const fs = require('fs');

const filePath = 'src/admin/admin.repository.ts';
let content = fs.readFileSync(filePath, 'utf8');

// Function to convert a map callback to a for loop
function convertMapToForLoop(content, startIndex) {
  const mapRegex = /(\w+):\s+(\w+)\.map\(function\s*\((\w+):\s*any\)\s*\{/g;
  let match;
  let lastIndex = 0;
  let result = '';
  
  while ((match = mapRegex.exec(content)) !== null) {
    const propName = match[1];
    const arrayName = match[2];
    const paramName = match[3];
    const startPos = match.index;
    
    // Find the closing })) for this map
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
            // Check if next chars are }))))
            if (content.slice(i + 1, i + 5) === '}))') {
              endPos = i + 5;
              break;
            }
          }
        }
      }
    }
    
    if (endPos === -1) {
      console.error('Could not find end for', propName);
      break;
    }
    
    const mapCode = content.slice(startPos, endPos);
    
    // Extract the return object
    const returnMatch = mapCode.match(/return\s+(\{[\s\S]*?\});/);
    if (!returnMatch) {
      console.error('Could not find return for', propName);
      break;
    }
    
    const returnObj = returnMatch[1];
    
    // Generate for loop replacement
    const replacement = `${propName}: (function () {
      const result = [];
      for (const ${paramName} of ${arrayName}) {
        result.push(${returnObj});
      }
      return result;
    })(),`;
    
    result += content.slice(lastIndex, startPos) + replacement;
    lastIndex = endPos;
  }
  
  result += content.slice(lastIndex);
  return result;
}

content = convertMapToForLoop(content, 0);
fs.writeFileSync(filePath, content);
console.log('Done');
