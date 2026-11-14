Pod::Spec.new do |s|
  s.name           = 'AgapeShare'
  s.version        = '1.0.0'
  s.summary        = 'Sends a verse picture straight to one app (Facebook, Instagram, WhatsApp, X, Telegram, TikTok).'
  s.description    = s.summary
  s.license        = 'MIT'
  s.author         = 'Agape Care'
  s.homepage       = 'https://askholybible.com'
  s.platforms      = { :ios => '16.4' }
  s.swift_version  = '5.9'
  s.source         = { git: '' }
  s.static_framework = true
  s.dependency 'ExpoModulesCore'
  s.frameworks     = 'LinkPresentation', 'Photos', 'UIKit'
  s.source_files   = '**/*.{h,m,swift}'
  s.pod_target_xcconfig = { 'DEFINES_MODULE' => 'YES', 'SWIFT_COMPILATION_MODE' => 'wholemodule' }
end
