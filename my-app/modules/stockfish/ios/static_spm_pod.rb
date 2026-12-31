# Lets a static pod use a Swift package that has a C target, as ChessKitEngine does. React Native
# 0.86's `spm_dependency` (scripts/cocoapods/spm.rb) leaves two things out for such a pod:
#
# - It declares the package product but adds no link entry for it, which Xcode does when you add a
#   package by hand. The entry puts the package's object files into the pod's library.
# - Xcode writes the C target's module map to the shared products folder and to the pod's own build
#   folder, then rejects the pair: "redefinition of module". React Native 0.87 avoids that by
#   building the pod straight into the shared folder, and this does the same.
#
# It does nothing on React Native 0.87 and later. Delete it with the move to Expo SDK 58.
module StaticSpmPod
  def apply_on_post_install(installer)
    super
    pods = @dependencies_by_pod.keys.select do |name|
      target = installer.pods_project.targets.find { |t| t.name == name }
      next false unless target&.product_type == 'com.apple.product-type.library.static'

      link_packages(installer.pods_project, target)
      target.build_configurations.each do |config|
        config.build_settings['CONFIGURATION_BUILD_DIR'] = '${PODS_CONFIGURATION_BUILD_DIR}'
      end
    end
    move_module_map_references(installer, pods)
  end

  private

  def link_packages(project, target)
    phase = target.frameworks_build_phase
    target.package_product_dependencies.each do |product|
      next if phase.files.any? { |file| file.product_ref == product }

      file = project.new(Xcodeproj::Project::Object::PBXBuildFile)
      file.product_ref = product
      phase.files << file
    end
  end

  # The pod's own module map moves along with its build folder.
  def move_module_map_references(installer, pods)
    installer.aggregate_targets.each do |aggregate|
      aggregate.xcconfigs.each do |config_name, xcconfig|
        %w[OTHER_CFLAGS OTHER_SWIFT_FLAGS].each do |key|
          pods.each do |pod|
            xcconfig.attributes[key] = xcconfig.attributes[key]&.gsub(
              "${PODS_CONFIGURATION_BUILD_DIR}/#{pod}/#{pod}.modulemap",
              "${PODS_CONFIGURATION_BUILD_DIR}/#{pod}.modulemap"
            )
          end
        end
        xcconfig.save_as(aggregate.xcconfig_path(config_name))
      end
    end
  end
end

if defined?(SPMManager) && !SPMManager.private_method_defined?(:rewrite_aggregate_modulemap_references)
  SPMManager.prepend(StaticSpmPod)
end
