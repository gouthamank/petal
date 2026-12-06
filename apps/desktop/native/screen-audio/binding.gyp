{
    "targets": [
        {
            "target_name": "screen_audio",
            "conditions": [
                [
                    "OS=='mac'",
                    {
                        "sources": ["src/screen_audio.mm"],
                        "include_dirs": ["<!@(node -p \"require('node-addon-api').include\")"],
                        "defines": ["NAPI_VERSION=8", "NAPI_DISABLE_CPP_EXCEPTIONS"],
                        "xcode_settings": {
                            "CLANG_ENABLE_OBJC_ARC": "YES",
                            "CLANG_CXX_LANGUAGE_STANDARD": "c++20",
                            "MACOSX_DEPLOYMENT_TARGET": "12.0",
                            "OTHER_LDFLAGS": [
                                "-framework AppKit",
                                "-framework AudioToolbox",
                                "-framework CoreAudio",
                                "-framework CoreGraphics",
                                "-framework Foundation"
                            ]
                        }
                    }
                ]
            ]
        }
    ]
}
