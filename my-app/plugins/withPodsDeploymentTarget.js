// Raises pod targets that are below the app's own iOS deployment target.
//
// react-native-svg's resource bundle still asks for iOS 12.4, and Xcode 27 fails the build
// for anything under 15.0. React Native's post-install hook doesn't touch bundle targets.
const { withPodfile } = require('expo/config-plugins');

const MIN_IOS = '15.1';
const MARKER = '# withPodsDeploymentTarget';

const HOOK = `
    ${MARKER}
    installer.pods_project.targets.each do |target|
      target.build_configurations.each do |build_config|
        current = build_config.build_settings['IPHONEOS_DEPLOYMENT_TARGET']
        if current && Gem::Version.new(current) < Gem::Version.new('${MIN_IOS}')
          build_config.build_settings['IPHONEOS_DEPLOYMENT_TARGET'] = '${MIN_IOS}'
        end
      end
    end`;

module.exports = function withPodsDeploymentTarget(config) {
  return withPodfile(config, (config) => {
    const { contents } = config.modResults;
    if (contents.includes(MARKER)) return config;
    const anchor = /react_native_post_install\([\s\S]*?\n    \)/;
    if (!anchor.test(contents)) {
      throw new Error('withPodsDeploymentTarget: react_native_post_install not found in the Podfile');
    }
    config.modResults.contents = contents.replace(anchor, (call) => call + HOOK);
    return config;
  });
};
