const { getDefaultConfig } = require('@react-native/metro-config');

const config = getDefaultConfig(__dirname);
// so that `require('./buddy.blooby')` is a file to ship, like a picture
config.resolver.assetExts.push('blooby');

module.exports = config;
