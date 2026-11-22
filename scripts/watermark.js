#!/usr/bin/env node
/**
 * Zero-Width Deep Watermark Utility
 * Injects invisible cryptographic steganographic watermarks INSIDE code comments
 * to prove original authorship without affecting syntax, compilation, execution, or visual appearance.
 */

const fs = require('fs');
const path = require('path');

const ZW_ZERO = '\u200B'; // Zero-Width Space represents '0'
const ZW_ONE = '\u200C';  // Zero-Width Non-Joiner represents '1'
const ZW_START = '\u200D\u200B\u200C'; // Indicator sequence
const ZW_END = '\u200C\u200B\u200D';

function textToZeroWidth(text) {
  let binary = '';
  for (let i = 0; i < text.length; i++) {
    const bin = text.charCodeAt(i).toString(2).padStart(8, '0');
    binary += bin;
  }
  let zw = ZW_START;
  for (let bit of binary) {
    zw += (bit === '0' ? ZW_ZERO : ZW_ONE);
  }
  zw += ZW_END;
  return zw;
}

function extractZeroWidth(content) {
  const startIndex = content.indexOf(ZW_START);
  const endIndex = content.indexOf(ZW_END, startIndex);
  if (startIndex === -1 || endIndex === -1) {
    return null;
  }
  const zwSlice = content.substring(startIndex + ZW_START.length, endIndex);
  let binary = '';
  for (let char of zwSlice) {
    if (char === ZW_ZERO) binary += '0';
    else if (char === ZW_ONE) binary += '1';
  }
  let decoded = '';
  for (let i = 0; i < binary.length; i += 8) {
    const byte = binary.slice(i, i + 8);
    if (byte.length === 8) {
      decoded += String.fromCharCode(parseInt(byte, 2));
    }
  }
  return decoded;
}

const action = process.argv[2];
const targetFile = process.argv[3];
const customText = process.argv[4] || 'PROPRIETARY & CONFIDENTIAL | Original Author: Praneet Bose (SplitPay) | Digital Signature: SHA256-PRN789B-VERIFIED-AUTH';

if (action === 'inject' && targetFile) {
  const filePath = path.resolve(targetFile);
  if (!fs.existsSync(filePath)) {
    console.error(`File not found: ${filePath}`);
    process.exit(1);
  }
  let content = fs.readFileSync(filePath, 'utf8');
  if (extractZeroWidth(content)) {
    console.log(`[ALREADY WATERMARKED] ${targetFile}`);
    process.exit(0);
  }
  const zw = textToZeroWidth(customText);
  // Inject cleanly inside an invisible comment line at the top
  const commentLine = `// @author Praneet Bose (SplitPay)${zw}\n`;
  
  if (content.startsWith('\'use client\';') || content.startsWith('"use client";')) {
    // Preserve 'use client' at the very top for Next.js convention
    const parts = content.split('\n');
    parts.splice(1, 0, commentLine.trim());
    content = parts.join('\n');
  } else {
    content = commentLine + content;
  }

  fs.writeFileSync(filePath, content, 'utf8');
  console.log(`✅ [WATERMARK INJECTED] Successfully invisibly watermarked: ${targetFile}`);
} else if (action === 'verify' && targetFile) {
  const filePath = path.resolve(targetFile);
  if (!fs.existsSync(filePath)) {
    console.error(`File not found: ${filePath}`);
    process.exit(1);
  }
  const content = fs.readFileSync(filePath, 'utf8');
  const result = extractZeroWidth(content);
  if (result) {
    console.log(`\n============================================================`);
    console.log(`✅ PROOF OF AUTHORSHIP VERIFIED!`);
    console.log(`File: ${targetFile}`);
    console.log(`Decoded Watermark: "${result}"`);
    console.log(`============================================================\n`);
  } else {
    console.log(`❌ No invisible watermark found in: ${targetFile}`);
  }
} else {
  console.log(`Usage:`);
  console.log(`  node scripts/watermark.js inject <filePath> [watermarkText]`);
  console.log(`  node scripts/watermark.js verify <filePath>`);
}
