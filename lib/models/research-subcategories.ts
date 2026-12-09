import type { DomainId } from "@/lib/models/research";

type SubcategoryRule = {
  id: string;
  domain: DomainId;
  label: string;
  icon: string;
  product?: RegExp;
  description?: RegExp;
};

export const subcategories = [
  { id: "browsers", domain: "web", label: "Browsers", icon: "browser", product: /^(?:(?:google )?chrome(?: browser| for (?:android|ios))?|chromium(?: browser)?|(?:mozilla )?firefox(?: esr| for (?:android|ios))?|(?:apple )?safari(?: technology preview)?|(?:microsoft )?edge browser|microsoft edge(?: chromium based)?|internet explorer(?: \d+)?|brave(?: browser)?|opera(?: browser| gx)?|vivaldi(?: browser)?|browser|web browser)$/i, description: /\b(?:in|affects) (?:google chrome|chromium|mozilla firefox|firefox(?: esr)?|apple safari|safari|microsoft edge|brave browser|opera browser) (?:before|prior to|through|versions?|allows?)\b/i },
  { id: "web-servers", domain: "web", label: "Web servers", icon: "server", product: /^(?:(?:(?:apache|oracle) )?http server|(?:apache )?httpd|nginx(?: plus)?|openresty|(?:microsoft )?(?:internet information services|iis)|caddy(?: server)?|lighttpd|litespeed web server|openlitespeed|(?:apache )?tomcat(?: \d+)?|(?:apache )?tomee(?: plus| plume| webprofile)?|web server)$/i, description: /\b(?:in|affects) (?:apache http server|apache httpd|nginx|openresty|microsoft iis|internet information services|lighttpd|apache tomcat|apache tomee) (?:before|prior to|through|versions?|allows?)\b/i },
  { id: "site-platforms", domain: "web", label: "Site platforms", icon: "layout", product: /^(?:wordpress|drupal(?: core)?|joomla(?: cms)?|woocommerce|magento(?: open source)?|adobe commerce|shopify|typo3(?: cms)?|craft cms|ghost cms|prestashop|opencart|moodle|content management system|cms)$/i, description: /\b(?:(?:plugin|theme) for wordpress|(?:module|theme) for drupal|(?:plugin|extension) for (?:woocommerce|joomla)|(?:in|affects) (?:wordpress|drupal|joomla|woocommerce|magento|adobe commerce|typo3|craft cms|prestashop|opencart|moodle) (?:before|prior to|through|versions?|allows?))\b/i },

  { id: "firewalls", domain: "networking", label: "Firewalls", icon: "shield", product: /^(?:fortios|fortigate(?: [a-z]*\d+\w*)?|pan os|palo alto networks pan os|pfsense|opnsense|(?:cisco )?(?:asa|adaptive security appliance|firepower(?: threat defense)?)|sonicos|sophos firewall|check point firewall|(?:juniper )?srx(?:\d+)?|firewall)$/i },
  { id: "vpn", domain: "networking", label: "VPNs", icon: "network", product: /^(?:openvpn(?: connect| access server)?|wireguard|strongswan|openswan|libreswan|openconnect|globalprotect(?: app)?|(?:cisco )?anyconnect(?: secure mobility client)?|forticlient vpn|vpn(?: client| gateway| server))$/i },
  { id: "dns", domain: "networking", label: "DNS", icon: "globe", product: /^(?:(?:isc )?bind(?: ?9)?|powerdns(?: authoritative server| recursor)?|unbound|dnsmasq|knot dns|knot resolver|coredns|maradns|nsd|(?:windows )?dns server)$/i },
  { id: "routing-switching", domain: "networking", label: "Routing & switching", icon: "network", product: /^(?:cisco ios(?: software)?|(?:cisco )?(?:ios xe|ios xr|nx os)(?: software)?|(?:juniper )?junos(?: os| os evolved)?|openwrt|routeros|frrouting|quagga|arista eos|router|network switch)$/i },

  { id: "windows", domain: "os", label: "Windows", icon: "layout", product: /^(?:microsoft )?windows(?: (?:server ?)?(?:\d{1,4}|xp|vista|rt)(?: (?:r2|sp\d+|\d{2}h[12]|[a-z]+ edition))?)?$/i },
  { id: "linux", domain: "os", label: "Linux", icon: "terminal", product: /^(?:linux(?: kernel)?|ubuntu(?: linux| core)?|debian(?: linux)?|(?:red hat )?enterprise linux(?: (?:e4s|eus|aus|for .+))?|rhel|fedora(?: linux)?|(?:suse )?linux enterprise(?: server| desktop)?|opensuse(?: leap| tumbleweed)?|alpine linux|arch linux|centos(?: linux| stream)?|rocky linux|almalinux|oracle linux|amazon linux|chrome ?os)$/i },
  { id: "macos", domain: "os", label: "macOS", icon: "terminal", product: /^(?:apple )?(?:mac ?os(?: x)?|os x)(?: server)?$/i },
  { id: "unix-bsd", domain: "os", label: "Unix & BSD", icon: "terminal", product: /^(?:freebsd|openbsd|netbsd|dragonfly ?bsd|(?:oracle )?solaris|(?:ibm )?aix|hp ux|illumos|unix)$/i },

  { id: "postgresql", domain: "databases", label: "PostgreSQL", icon: "database", product: /^(?:postgresql|postgres(?: pro)?|edb postgres advanced server|aurora postgresql)$/i },
  { id: "mysql-mariadb", domain: "databases", label: "MySQL & MariaDB", icon: "database", product: /^(?:mysql(?: server| community server| enterprise server)?|mariadb(?: server)?|percona server(?: for mysql)?|aurora mysql)$/i },
  { id: "mongodb", domain: "databases", label: "MongoDB", icon: "database", product: /^mongodb(?: server| enterprise server| community server| atlas)?$/i },
  { id: "other-sql", domain: "databases", label: "Other SQL engines", icon: "database", product: /^(?:sqlite|(?:microsoft )?sql server|oracle database(?: server)?|db2|firebird|duckdb|h2 database|cockroachdb)$/i },
  { id: "nosql-search", domain: "databases", label: "NoSQL & search", icon: "database", product: /^(?:redis(?: server| stack)?|valkey|memcached|(?:apache )?(?:cassandra|couchdb|solr)|elastic ?search|opensearch|neo4j|couchbase(?: server)?)$/i },

  { id: "cameras", domain: "embedded", label: "Cameras", icon: "chip", product: /^(?:ip|network|smart|security|surveillance) cameras?(?: firmware)?$/i },
  { id: "industrial-controllers", domain: "embedded", label: "Controllers", icon: "chip", product: /^(?:industrial controller|programmable logic controller|plc|scada|(?:simatic )?s7 (?:1200|1500)(?: cpu| firmware)?|modicon(?: m\d+)?(?: firmware)?|(?:compact|control)logix(?: \w+)?(?: firmware)?)$/i },
  { id: "embedded-firmware", domain: "embedded", label: "Firmware & RTOS", icon: "chip", product: /^(?:freertos|zephyr(?: rtos)?|esp32(?: \w+)?|esp idf|micropython|rt thread|threadx|nuttx|vxworks|embedded linux|(?:iot|device|printer|smart lock|smart home) firmware|embedded software)$/i },

  { id: "containers", domain: "cloud", label: "Containers", icon: "layers", product: /^(?:docker(?: desktop| engine)?|moby|containerd|runc|crun|podman|buildah|nerdctl|cri o|lxc|lxd|container runtime)$/i },
  { id: "kubernetes", domain: "cloud", label: "Kubernetes", icon: "network", product: /^(?:kubernetes|kubelet|kube proxy|kube apiserver|kubectl|k3s|rke2|openshift(?: container platform)?|(?:kubernetes )?ingress nginx)$/i },
  { id: "vmware", domain: "cloud", label: "VMware", icon: "cloud", product: /^(?:(?:vmware )?(?:esxi|vsphere(?: client)?|vcenter(?: server)?|nsx(?: t| data center)?)|vmware (?:workstation(?: pro| player)?|fusion(?: pro)?|cloud foundation))$/i },
  { id: "virtualization", domain: "cloud", label: "Other virtualization", icon: "cloud", product: /^(?:virtualbox|(?:oracle )?vm virtualbox|openstack|(?:xen )?hypervisor|xen|xenserver|qemu|kvm|hyper v|proxmox ve|libvirt)$/i },

  { id: "android", domain: "mobile", label: "Android", icon: "mobile", product: /^(?:(?:google )?android(?: os| framework| kernel| security bulletin)?|android open source project|aosp)$/i },
  { id: "apple-mobile", domain: "mobile", label: "Apple mobile OS", icon: "mobile", product: /^(?:apple )?(?:ios|ipados|iphone os|watchos|visionos|tvos)$/i },
  { id: "mobile-apps", domain: "mobile", label: "Mobile apps", icon: "mobile", product: /^(?!.*\b(?:os|kernel|framework)\b)(?:mobile (?:app|application)|android (?:app|application)|ios (?:app|application)|.+ (?:mobile (?:app|application)|app for (?:android|ios|ipados)|for (?:android|ios|ipados)))$/i },

  { id: "processors", domain: "hardware", label: "Processors", icon: "cpu", product: /^(?:(?:intel )?(?:xeon|pentium|celeron|core i[3579])(?: .+)?|(?:amd )?(?:epyc|ryzen(?: threadripper)?|athlon)(?: .+)?|(?:arm )?cortex [armx]\d+|(?:apple )?m[1-9](?: pro| max| ultra)?|processor|cpu|microcode)$/i },
  { id: "bios-uefi", domain: "hardware", label: "BIOS / UEFI", icon: "chip", product: /^(?:bios(?: firmware)?|uefi(?: firmware)?|edk ?2|tianocore|insydeh2o|aptio|.+ (?:bios|uefi)(?: firmware)?)$/i },
  { id: "chipsets", domain: "hardware", label: "Chipsets & SoCs", icon: "chip", product: /^(?:chipset|system on chip|.+ chipset|(?:qualcomm )?snapdragon(?: .+)?|(?:samsung )?exynos(?: .+)?)$/i },

  { id: "frameworks", domain: "libraries", label: "Frameworks", icon: "code", product: /^(?:react(?: dom)?|next js|angular(?: js)?|vue(?: js)?|django|flask|fastapi|(?:ruby on )?rails|spring(?: framework| boot| security)|laravel|symfony|express(?: js)?|asp net(?: core)?)$/i },
  { id: "packages", domain: "libraries", label: "Libraries & packages", icon: "code", product: /^(?:openssl|libssl|libxml2?|libpng|zlib|curl|libcurl|libssh2?|glibc|musl|(?:apache )?log4j|jackson databind|lodash|axios|requests|urllib3|pillow|numpy|libarchive|software library)$/i, description: /\b(?:the (?:npm|pypi|rust|python|ruby) (?:package|library)|(?:npm|pypi) package [^\s]+ (?:before|prior to|through|versions?|contains))\b/i },
  { id: "build-tools", domain: "libraries", label: "Build & developer tools", icon: "terminal", product: /^(?:gcc|llvm|clang|(?:apache )?maven|gradle|jenkins|github actions|gitlab(?: ce| ee)?|git|cmake|meson|make|node js|npm|pnpm|yarn|pip|poetry|rustup|cargo|bun)$/i },

  { id: "product-listed", domain: "unclassified", label: "Product listed", icon: "layers" },
  { id: "product-unspecified", domain: "unclassified", label: "Product not specified", icon: "search" },
] as const satisfies readonly SubcategoryRule[];

export type SubcategoryId = typeof subcategories[number]["id"];
export const subcategoryFor = (id: string) => subcategories.find((item) => item.id === id);
export const subcategoriesFor = (domain: string) => subcategories.filter((item) => item.domain === domain);
