// swift-tools-version:5.9
import PackageDescription

let package = Package(
    name: "CineCore",
    platforms: [.iOS(.v17), .macOS(.v13)],
    products: [.library(name: "CineCore", targets: ["CineCore"])],
    targets: [
        .target(name: "CineCore"),
        .testTarget(name: "CineCoreTests", dependencies: ["CineCore"]),
    ]
)
