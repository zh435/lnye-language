plugins {
    id("com.android.application")
    id("org.jetbrains.kotlin.android")
    id("org.jetbrains.kotlin.plugin.compose")
}

android {
    namespace = "com.lnye.ide"
    compileSdk = 34

    defaultConfig {
        applicationId = "com.lnye.ide"
        minSdk = 26
        targetSdk = 34
        versionCode = 168
        versionName = "1.4.16"
    }

    signingConfigs {
        create("release") {
            // 签名材料（lnye-release.jks）不入库；口令不写进仓库，走环境变量传入：
            //   LNYE_ANDROID_STORE_PASSWORD / LNYE_ANDROID_KEY_PASSWORD / LNYE_ANDROID_KEY_ALIAS
            storeFile = file("../lnye-release.jks")
            storePassword = System.getenv("LNYE_ANDROID_STORE_PASSWORD") ?: ""
            keyAlias = System.getenv("LNYE_ANDROID_KEY_ALIAS") ?: "lnye"
            keyPassword = System.getenv("LNYE_ANDROID_KEY_PASSWORD") ?: ""
        }
    }

    buildTypes {
        release {
            isMinifyEnabled = false
            signingConfig = signingConfigs.getByName("release")
        }
        debug {
            // 开源仓库默认用 Android debug 签名；release 签名需自备 jks 并配好上述环境变量
        }
    }

    compileOptions {
        sourceCompatibility = JavaVersion.VERSION_17
        targetCompatibility = JavaVersion.VERSION_17
    }
    kotlinOptions { jvmTarget = "17" }

    buildFeatures { compose = true }
    packaging { resources.excludes += setOf("META-INF/*.kotlin_module", "META-INF/*.version") }
}

dependencies {
    implementation(platform("androidx.compose:compose-bom:2024.06.00"))
    implementation("androidx.core:core-ktx:1.13.1")
    implementation("androidx.activity:activity-compose:1.9.0")
    implementation("androidx.compose.ui:ui")
    implementation("androidx.compose.ui:ui-graphics")
    implementation("androidx.compose.foundation:foundation")
    implementation("androidx.compose.material3:material3")
    implementation("androidx.compose.material:material-icons-extended")
    testImplementation("junit:junit:4.13.2")
}
