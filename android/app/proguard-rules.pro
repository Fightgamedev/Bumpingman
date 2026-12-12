# Keep Capacitor and Cordova bridge interfaces intact under R8 minification
-keep class com.getcapacitor.** { *; }
-keep class com.bumpingman.arcade.** { *; }
-keepclassmembers class * {
    @android.webkit.JavascriptInterface <methods>;
    @com.getcapacitor.PluginMethod <methods>;
}
-keepattributes *Annotation*,Signature,InnerClasses,EnclosingMethod
-dontwarn org.apache.cordova.**
