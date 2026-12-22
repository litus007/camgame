plugins {
    id("com.android.application")
    id("org.jetbrains.kotlin.android")
}

// Copia la web (PopToy) dins de l'APK a src/main/assets/www abans de compilar.
val syncWebAssets by tasks.registering(Copy::class) {
    val repoRoot = rootProject.projectDir.parentFile
    from(repoRoot) {
        include("index.html", "camera.html", "descarrega.html", "manifest.webmanifest", "css/**", "js/**", "vendor/**", "icons/**", "art/*.webp", "art/*.jpg")
    }
    into(layout.projectDirectory.dir("src/main/assets/www"))
}
tasks.named("preBuild") { dependsOn(syncWebAssets) }

android {
    namespace = "com.esportsmagics.poptoy"
    compileSdk = 34
    buildToolsVersion = "36.0.0"

    defaultConfig {
        applicationId = "com.esportsmagics.poptoy"
        minSdk = 24
        targetSdk = 34
        versionCode = 1
        versionName = "1.0"
    }

    buildTypes {
        release {
            isMinifyEnabled = false
        }
    }

    compileOptions {
        sourceCompatibility = JavaVersion.VERSION_17
        targetCompatibility = JavaVersion.VERSION_17
    }
    kotlinOptions {
        jvmTarget = "17"
    }
}

dependencies {
    // Sense dependencies externes: nomes Android + WebView del sistema.
}
