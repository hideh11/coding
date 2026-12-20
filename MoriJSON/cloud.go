package main

// Only the Windows SDK's named cloud placeholder tags are allowed. The four
// CLOUD_MASK bits distinguish CLOUD through CLOUD_F. Never admit other tags
// just because a reparse point is not a symbolic link.
func cloudTag(t uint32) bool {
	const (
		cloud           = 0x9000001a
		cloudMask       = 0x0000f000
		oneDrive        = 0x80000021
		filePlaceholder = 0x80000015
	)
	return t&^cloudMask == cloud || t == oneDrive || t == filePlaceholder
}
