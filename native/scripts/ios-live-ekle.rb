# RoutAN: Xcode projesine kayıt eklentisini (uygulama hedefi) ve
# Live Activity widget eklentisini (RoutanLive hedefi) ekler. macOS'ta CI içinde çalışır.
# Kullanım: ruby scripts/ios-live-ekle.rb <paket-kimliği> <sürüm> <derleme-no>
require 'xcodeproj'

bundle, ver, build = ARGV
proj_path = 'ios/App/App.xcodeproj'
proj = Xcodeproj::Project.open(proj_path)
app = proj.targets.find { |t| t.name == 'App' } or abort 'App hedefi yok'

app_group = proj.main_group.children.find { |g| g.respond_to?(:path) && g.path == 'App' && g.isa == 'PBXGroup' }
app_group = app_group.children.find { |g| g.isa == 'PBXGroup' && g.path == 'App' } || app_group
abort 'App grubu yok' unless app_group

%w[RoutanRecorderPlugin.swift RoutanLiveShared.swift].each do |f|
  next if app_group.files.any? { |r| r.path == f }
  ref = app_group.new_reference(f)
  app.add_file_references([ref])
end

unless proj.targets.any? { |t| t.name == 'RoutanLive' }
  w = proj.new_target(:app_extension, 'RoutanLive', :ios, '17.0', nil, :swift)
  grp = proj.main_group.new_group('RoutanLive', 'RoutanLive')
  refs = %w[RoutanLiveWidget.swift RoutanLiveShared.swift].map { |f| grp.new_reference(f) }
  grp.new_reference('Info.plist')
  w.add_file_references(refs)
  w.build_configurations.each do |c|
    s = c.build_settings
    s['PRODUCT_BUNDLE_IDENTIFIER'] = "#{bundle}.live"
    s['PRODUCT_NAME'] = '$(TARGET_NAME)'
    s['INFOPLIST_FILE'] = 'RoutanLive/Info.plist'
    s['GENERATE_INFOPLIST_FILE'] = 'NO'
    s['SWIFT_VERSION'] = '5.0'
    s['IPHONEOS_DEPLOYMENT_TARGET'] = '17.0'
    s['TARGETED_DEVICE_FAMILY'] = '1,2'
    s['MARKETING_VERSION'] = ver
    s['CURRENT_PROJECT_VERSION'] = build
    s['SKIP_INSTALL'] = 'YES'
    s['APPLICATION_EXTENSION_API_ONLY'] = 'YES'
    s['LD_RUNPATH_SEARCH_PATHS'] = ['$(inherited)', '@executable_path/Frameworks', '@executable_path/../../Frameworks']
    s['CODE_SIGN_STYLE'] = 'Automatic'
    s['ENABLE_USER_SCRIPT_SANDBOXING'] = 'NO'
  end
  app.add_dependency(w)
  embed = app.copy_files_build_phases.find { |p| p.name == 'Embed Foundation Extensions' || p.name == 'Embed App Extensions' }
  embed ||= app.new_copy_files_build_phase('Embed Foundation Extensions')
  embed.symbol_dst_subfolder_spec = :plug_ins
  bf = embed.add_file_reference(w.product_reference, true)
  bf.settings = { 'ATTRIBUTES' => ['RemoveHeadersOnCopy'] }
end

proj.save
puts 'Live Activity hedefi eklendi'
