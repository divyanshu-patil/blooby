# NitroUI compiles cpp/ and android/src/main/cpp into its BloobyNative target. This is what is ours to add
target_compile_options(BloobyNative PRIVATE -ffp-contract=off)
target_link_libraries(BloobyNative android log EGL GLESv3 z)
# Kotlin finds these by name, so they are kept though no C++ asks for them
target_link_options(BloobyNative INTERFACE "LINKER:--undefined-glob=Java_com_bloobynative_*")
