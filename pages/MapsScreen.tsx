import React, { useEffect, useRef, useState } from 'react';
import { Search, MapPin, Navigation, Phone, Mic, Siren, Clock, Shield, ChevronRight, Circle, Locate, Star, Route, X, Loader2 } from 'lucide-react';
import { hospitalsApi, ambulancesApi } from '../services/api';

interface NearbyHospital {
    place_id: string;
    name: string;
    vicinity: string;
    geometry: {
        location: {
            lat: () => number;
            lng: () => number;
        };
    };
    rating?: number;
    user_ratings_total?: number;
    opening_hours?: {
        open_now: boolean;
    };
    photos?: any[];
    distance?: number;
    duration?: string;
}

const loadGoogleMaps = (apiKey: string): Promise<void> => {
    return new Promise((resolve, reject) => {
        if ((window as any).google?.maps) {
            resolve();
            return;
        }

        const script = document.createElement('script');
        script.src = `https://maps.googleapis.com/maps/api/js?key=${apiKey}&libraries=places,geometry`;
        script.async = true;
        script.defer = true;
        script.onload = () => resolve();
        script.onerror = () => reject(new Error('Failed to load Google Maps'));
        document.head.appendChild(script);
    });
};

const MapsScreen: React.FC = () => {
    const mapRef = useRef<HTMLDivElement>(null);
    const mapInstanceRef = useRef<any>(null);
    const userMarkerRef = useRef<any>(null);
    const ambulanceMarkerRef = useRef<any>(null);
    const hospitalMarkersRef = useRef<any[]>([]);
    const placesServiceRef = useRef<any>(null);
    const directionsServiceRef = useRef<any>(null);
    const directionsRendererRef = useRef<any>(null);

    const [nearbyHospitals, setNearbyHospitals] = useState<NearbyHospital[]>([]);
    const [activeRequest, setActiveRequest] = useState<any | null>(null);
    const [tracking, setTracking] = useState<any | null>(null);
    const [mapError, setMapError] = useState<string | null>(null);
    const [userLocation, setUserLocation] = useState<{ lat: number; lng: number } | null>(null);
    const [isSearching, setIsSearching] = useState(false);
    const [selectedHospital, setSelectedHospital] = useState<NearbyHospital | null>(null);
    const [searchQuery, setSearchQuery] = useState('');
    const [activeFilter, setActiveFilter] = useState<'emergency' | 'icu' | '24h' | null>('emergency');
    const [sheetPosition, setSheetPosition] = useState<'collapsed' | 'half' | 'full'>('half');

    const mapsApiKey = import.meta.env.VITE_GOOGLE_MAPS_API_KEY as string | undefined;
    
    // Draggable sheet refs
    const sheetRef = useRef<HTMLDivElement>(null);
    const dragStartY = useRef<number>(0);
    const currentTranslateY = useRef<number>(0);

    // Get sheet height based on position
    const getSheetHeight = () => {
        switch (sheetPosition) {
            case 'collapsed': return '120px';
            case 'half': return '50%';
            case 'full': return '85%';
            default: return '50%';
        }
    };

    // Handle touch/drag events for bottom sheet
    const handleDragStart = (e: React.TouchEvent | React.MouseEvent) => {
        const clientY = 'touches' in e ? e.touches[0].clientY : e.clientY;
        dragStartY.current = clientY;
    };

    const handleDragEnd = (e: React.TouchEvent | React.MouseEvent) => {
        const clientY = 'changedTouches' in e ? e.changedTouches[0].clientY : e.clientY;
        const diff = clientY - dragStartY.current;
        
        // Swipe down - collapse
        if (diff > 50) {
            if (sheetPosition === 'full') {
                setSheetPosition('half');
            } else if (sheetPosition === 'half') {
                setSheetPosition('collapsed');
            }
        }
        // Swipe up - expand
        else if (diff < -50) {
            if (sheetPosition === 'collapsed') {
                setSheetPosition('half');
            } else if (sheetPosition === 'half') {
                setSheetPosition('full');
            }
        }
    };

    const clearHospitalMarkers = () => {
        hospitalMarkersRef.current.forEach((marker) => marker.setMap(null));
        hospitalMarkersRef.current = [];
        if (directionsRendererRef.current) {
            directionsRendererRef.current.setDirections({ routes: [] });
        }
    };

    // Search nearby hospitals using Google Places API
    const searchNearbyHospitals = (location: { lat: number; lng: number }) => {
        const googleMaps = (window as any).google;
        if (!googleMaps || !mapInstanceRef.current) {
            console.error('Google Maps not loaded');
            setIsSearching(false);
            return;
        }

        // Initialize Places service if not already done
        if (!placesServiceRef.current) {
            placesServiceRef.current = new googleMaps.maps.places.PlacesService(mapInstanceRef.current);
        }

        setIsSearching(true);
        clearHospitalMarkers();

        const request = {
            location: new googleMaps.maps.LatLng(location.lat, location.lng),
            radius: 10000, // 10km radius for better coverage
            type: 'hospital',
        };

        console.log('Searching hospitals near:', location);

        placesServiceRef.current.nearbySearch(request, (results: any[], status: string) => {
            console.log('Places API status:', status, 'Results:', results?.length || 0);
            
            if (status === googleMaps.maps.places.PlacesServiceStatus.OK && results && results.length > 0) {
                // Calculate distance for each hospital
                const hospitalsWithDistance = results.map((place: any) => {
                    const hospitalLat = typeof place.geometry.location.lat === 'function' 
                        ? place.geometry.location.lat() 
                        : place.geometry.location.lat;
                    const hospitalLng = typeof place.geometry.location.lng === 'function'
                        ? place.geometry.location.lng()
                        : place.geometry.location.lng;
                    
                    let distance = 0;
                    if (googleMaps.maps.geometry?.spherical) {
                        distance = googleMaps.maps.geometry.spherical.computeDistanceBetween(
                            new googleMaps.maps.LatLng(location.lat, location.lng),
                            new googleMaps.maps.LatLng(hospitalLat, hospitalLng)
                        ) / 1000; // Convert to km
                    }

                    return {
                        ...place,
                        distance: distance,
                        geometry: {
                            location: {
                                lat: () => hospitalLat,
                                lng: () => hospitalLng,
                            }
                        }
                    } as NearbyHospital;
                });

                // Sort by distance
                hospitalsWithDistance.sort((a, b) => (a.distance || 0) - (b.distance || 0));

                console.log('Found hospitals:', hospitalsWithDistance.length);
                setNearbyHospitals(hospitalsWithDistance);
                renderPlacesHospitalsOnMap(hospitalsWithDistance);
            } else {
                console.error('Places search failed:', status);
                // Try text search as fallback
                searchHospitalsTextFallback(location);
            }
            setIsSearching(false);
        });
    };

    // Fallback text search for hospitals
    const searchHospitalsTextFallback = (location: { lat: number; lng: number }) => {
        const googleMaps = (window as any).google;
        if (!googleMaps || !placesServiceRef.current) {
            // Use mock data if Places API is not available
            useMockHospitals(location);
            return;
        }

        const request = {
            query: 'hospital near me',
            location: new googleMaps.maps.LatLng(location.lat, location.lng),
            radius: 10000,
        };

        placesServiceRef.current.textSearch(request, (results: any[], status: string) => {
            console.log('Text search status:', status, 'Results:', results?.length || 0);
            
            if (status === googleMaps.maps.places.PlacesServiceStatus.OK && results) {
                const hospitalsWithDistance = results.map((place: any) => {
                    const hospitalLat = typeof place.geometry.location.lat === 'function' 
                        ? place.geometry.location.lat() 
                        : place.geometry.location.lat;
                    const hospitalLng = typeof place.geometry.location.lng === 'function'
                        ? place.geometry.location.lng()
                        : place.geometry.location.lng;

                    return {
                        ...place,
                        distance: 0,
                        vicinity: place.formatted_address || place.vicinity,
                        geometry: {
                            location: {
                                lat: () => hospitalLat,
                                lng: () => hospitalLng,
                            }
                        }
                    } as NearbyHospital;
                });

                setNearbyHospitals(hospitalsWithDistance);
                renderPlacesHospitalsOnMap(hospitalsWithDistance);
            } else {
                // Fallback to mock data
                useMockHospitals(location);
            }
        });
    };

    // Mock hospitals for when Places API is not available (billing not enabled)
    const useMockHospitals = (location: { lat: number; lng: number }) => {
        console.log('Using mock hospital data (enable Google Maps billing for real data)');
        
        const mockHospitals: NearbyHospital[] = [
            {
                place_id: 'mock1',
                name: 'City General Hospital',
                vicinity: 'Near your location',
                geometry: {
                    location: {
                        lat: () => location.lat + 0.01,
                        lng: () => location.lng + 0.005,
                    }
                },
                rating: 4.5,
                user_ratings_total: 234,
                opening_hours: { open_now: true },
                distance: 1.2,
            },
            {
                place_id: 'mock2',
                name: 'Apollo Hospital',
                vicinity: 'Main Road, City Center',
                geometry: {
                    location: {
                        lat: () => location.lat - 0.008,
                        lng: () => location.lng + 0.012,
                    }
                },
                rating: 4.7,
                user_ratings_total: 567,
                opening_hours: { open_now: true },
                distance: 1.8,
            },
            {
                place_id: 'mock3',
                name: 'Government District Hospital',
                vicinity: 'Hospital Road',
                geometry: {
                    location: {
                        lat: () => location.lat + 0.015,
                        lng: () => location.lng - 0.01,
                    }
                },
                rating: 4.0,
                user_ratings_total: 890,
                opening_hours: { open_now: true },
                distance: 2.1,
            },
            {
                place_id: 'mock4',
                name: 'Max Super Specialty Hospital',
                vicinity: 'NH Highway',
                geometry: {
                    location: {
                        lat: () => location.lat - 0.02,
                        lng: () => location.lng - 0.015,
                    }
                },
                rating: 4.8,
                user_ratings_total: 1234,
                opening_hours: { open_now: true },
                distance: 3.5,
            },
            {
                place_id: 'mock5',
                name: 'Care Hospital 24x7',
                vicinity: 'Ring Road Junction',
                geometry: {
                    location: {
                        lat: () => location.lat + 0.025,
                        lng: () => location.lng + 0.02,
                    }
                },
                rating: 4.3,
                user_ratings_total: 456,
                opening_hours: { open_now: true },
                distance: 4.2,
            },
        ];

        setNearbyHospitals(mockHospitals);
        renderPlacesHospitalsOnMap(mockHospitals);
    };

    // Render hospitals from Places API on map
    const renderPlacesHospitalsOnMap = (hospitals: NearbyHospital[]) => {
        const googleMaps = (window as any).google;
        if (!googleMaps || !mapInstanceRef.current) return;

        hospitals.forEach((hospital, index) => {
            const lat = hospital.geometry.location.lat();
            const lng = hospital.geometry.location.lng();

            const marker = new googleMaps.maps.Marker({
                position: { lat, lng },
                map: mapInstanceRef.current,
                title: hospital.name,
                icon: {
                    url: 'https://maps.google.com/mapfiles/ms/icons/hospitals.png',
                    scaledSize: new googleMaps.maps.Size(40, 40),
                },
                label: {
                    text: String(index + 1),
                    color: 'white',
                    fontSize: '12px',
                    fontWeight: 'bold',
                },
                animation: googleMaps.maps.Animation.DROP,
            });

            // Add click listener to show info
            marker.addListener('click', () => {
                setSelectedHospital(hospital);
                mapInstanceRef.current.panTo({ lat, lng });
                mapInstanceRef.current.setZoom(15);
            });

            hospitalMarkersRef.current.push(marker);
        });

        // Fit bounds to show all markers
        if (hospitals.length > 0 && userLocation) {
            const bounds = new googleMaps.maps.LatLngBounds();
            bounds.extend(new googleMaps.maps.LatLng(userLocation.lat, userLocation.lng));
            hospitals.slice(0, 5).forEach((h) => {
                bounds.extend(new googleMaps.maps.LatLng(
                    h.geometry.location.lat(),
                    h.geometry.location.lng()
                ));
            });
            mapInstanceRef.current.fitBounds(bounds, { padding: 50 });
        }
    };

    // Get directions to a hospital
    const getDirections = (hospital: NearbyHospital) => {
        const googleMaps = (window as any).google;
        if (!googleMaps || !userLocation || !directionsServiceRef.current) return;

        const destination = {
            lat: hospital.geometry.location.lat(),
            lng: hospital.geometry.location.lng(),
        };

        directionsServiceRef.current.route(
            {
                origin: new googleMaps.maps.LatLng(userLocation.lat, userLocation.lng),
                destination: new googleMaps.maps.LatLng(destination.lat, destination.lng),
                travelMode: googleMaps.maps.TravelMode.DRIVING,
            },
            (result: any, status: string) => {
                if (status === 'OK' && directionsRendererRef.current) {
                    directionsRendererRef.current.setDirections(result);
                }
            }
        );
    };

    // Open in Google Maps for navigation
    const openInGoogleMaps = (hospital: NearbyHospital) => {
        const lat = hospital.geometry.location.lat();
        const lng = hospital.geometry.location.lng();
        const url = `https://www.google.com/maps/dir/?api=1&destination=${lat},${lng}&travelmode=driving`;
        window.open(url, '_blank');
    };

    // Re-center on user location
    const centerOnUser = () => {
        if (!userLocation || !mapInstanceRef.current) return;
        mapInstanceRef.current.panTo(userLocation);
        mapInstanceRef.current.setZoom(14);
        searchNearbyHospitals(userLocation);
    };

    const renderHospitalsOnMap = (hospitals: any[]) => {
        // This function is kept for backend API compatibility
        // but we primarily use searchNearbyHospitals for Places API
        const googleMaps = (window as any).google;
        if (!googleMaps || !mapInstanceRef.current) return;

        hospitals.forEach((hospital) => {
            if (!hospital.location) return;
            const marker = new googleMaps.maps.Marker({
                position: { lat: hospital.location.latitude, lng: hospital.location.longitude },
                map: mapInstanceRef.current,
                title: hospital.name,
                icon: {
                    url: 'https://maps.google.com/mapfiles/ms/icons/red-dot.png',
                },
            });
            hospitalMarkersRef.current.push(marker);
        });
    };

    const renderAmbulanceOnMap = (trackingData: any | null) => {
        const googleMaps = (window as any).google;
        if (!googleMaps || !mapInstanceRef.current || !trackingData?.currentLocation) return;

        const position = {
            lat: trackingData.currentLocation.latitude,
            lng: trackingData.currentLocation.longitude,
        };

        if (!ambulanceMarkerRef.current) {
            ambulanceMarkerRef.current = new googleMaps.maps.Marker({
                position,
                map: mapInstanceRef.current,
                title: trackingData.vehicleNumber || 'Ambulance',
                icon: {
                    url: 'https://maps.google.com/mapfiles/ms/icons/green-dot.png',
                },
            });
        } else {
            ambulanceMarkerRef.current.setPosition(position);
        }
    };

    const loadHospitals = async (latitude: number, longitude: number) => {
        // Use Places API for nearby hospitals instead of backend
        searchNearbyHospitals({ lat: latitude, lng: longitude });
    };

    const loadAmbulanceTracking = async () => {
        try {
            const data = await ambulancesApi.getActiveRequest();
            setActiveRequest(data?.request || null);

            if (data?.request?.id) {
                const trackingData = await ambulancesApi.getRequestLocation(data.request.id);
                setTracking(trackingData?.tracking || null);
                renderAmbulanceOnMap(trackingData?.tracking || null);
            } else {
                setTracking(null);
            }
        } catch {
            setActiveRequest(null);
            setTracking(null);
        }
    };

    const handleTrackLive = () => {
        loadAmbulanceTracking();
    };

    const formatDistance = (value?: number) => (value || value === 0 ? `${value.toFixed(1)} km` : '—');
    const formatTime = (value?: number) => (value || value === 0 ? `${Math.max(1, Math.round(value * 3))} min` : '—');

    useEffect(() => {
        if (!mapsApiKey || !mapRef.current) return;

        let cancelled = false;

        const initMap = async (latitude: number, longitude: number) => {
            if (cancelled) return;

            const googleMaps = (window as any).google;
            
            // Create map instance
            mapInstanceRef.current = new googleMaps.maps.Map(mapRef.current, {
                center: { lat: latitude, lng: longitude },
                zoom: 14,
                disableDefaultUI: true,
                zoomControl: true,
                zoomControlOptions: {
                    position: googleMaps.maps.ControlPosition.RIGHT_CENTER,
                },
                styles: [
                    {
                        featureType: 'poi.medical',
                        elementType: 'labels',
                        stylers: [{ visibility: 'on' }],
                    },
                ],
            });

            // Initialize Places service
            placesServiceRef.current = new googleMaps.maps.places.PlacesService(mapInstanceRef.current);

            // Initialize Directions service
            directionsServiceRef.current = new googleMaps.maps.DirectionsService();
            directionsRendererRef.current = new googleMaps.maps.DirectionsRenderer({
                map: mapInstanceRef.current,
                suppressMarkers: true,
                polylineOptions: {
                    strokeColor: '#14b8a6',
                    strokeWeight: 5,
                },
            });

            // Save user location
            setUserLocation({ lat: latitude, lng: longitude });

            // User marker with custom styling
            userMarkerRef.current = new googleMaps.maps.Marker({
                position: { lat: latitude, lng: longitude },
                map: mapInstanceRef.current,
                title: 'You are here',
                icon: {
                    path: googleMaps.maps.SymbolPath.CIRCLE,
                    scale: 12,
                    fillColor: '#3b82f6',
                    fillOpacity: 1,
                    strokeColor: '#ffffff',
                    strokeWeight: 3,
                },
                zIndex: 1000,
            });

            // Add pulsing effect circle around user
            new googleMaps.maps.Circle({
                strokeColor: '#3b82f6',
                strokeOpacity: 0.3,
                strokeWeight: 2,
                fillColor: '#3b82f6',
                fillOpacity: 0.1,
                map: mapInstanceRef.current,
                center: { lat: latitude, lng: longitude },
                radius: 100,
            });

            // Search for nearby hospitals
            await Promise.all([
                loadHospitals(latitude, longitude),
                loadAmbulanceTracking(),
            ]);
        };

        const load = async () => {
            try {
                await loadGoogleMaps(mapsApiKey);
            } catch (error) {
                setMapError('Map failed to load');
                return;
            }

            navigator.geolocation.getCurrentPosition(
                (position) => initMap(position.coords.latitude, position.coords.longitude),
                () => initMap(19.0760, 72.8777)
            );
        };

        load();

        return () => {
            cancelled = true;
        };
    }, [mapsApiKey]);

    return (
        <div className="relative h-[calc(100vh-140px)] -mx-4 -mt-4 bg-slate-100 overflow-hidden flex flex-col font-sans">
            
            {/* 1. Map Background Layer - Full height behind everything */}
            <div className="absolute inset-0 z-0 bg-slate-200">
                <div ref={mapRef} className="w-full h-full" />

                {!mapsApiKey && (
                    <div className="absolute inset-0 flex items-center justify-center bg-white/80 text-slate-700 text-sm font-medium">
                        Add VITE_GOOGLE_MAPS_API_KEY to enable the map
                    </div>
                )}

                {mapError && (
                    <div className="absolute inset-0 flex items-center justify-center bg-white/80 text-red-600 text-sm font-medium">
                        {mapError}
                    </div>
                )}

                {/* Map Control Buttons */}
                <div className="absolute right-4 bottom-4 flex flex-col gap-2" style={{ bottom: sheetPosition === 'collapsed' ? '140px' : sheetPosition === 'half' ? '55%' : '88%' }}>
                    <button 
                        onClick={centerOnUser}
                        className="w-11 h-11 bg-white rounded-xl shadow-lg flex items-center justify-center text-teal-600 hover:bg-teal-50 transition-colors"
                        title="My Location"
                    >
                        <Locate size={22} />
                    </button>
                    <button 
                        onClick={() => setSheetPosition(sheetPosition === 'collapsed' ? 'half' : 'collapsed')}
                        className="w-11 h-11 bg-white rounded-xl shadow-lg flex items-center justify-center text-slate-600 hover:bg-slate-50 transition-colors"
                        title={sheetPosition === 'collapsed' ? 'Show List' : 'Hide List'}
                    >
                        <ChevronRight size={22} className={`transform transition-transform ${sheetPosition === 'collapsed' ? '-rotate-90' : 'rotate-90'}`} />
                    </button>
                </div>
            </div>

            {/* 2. Top Floating UI */}
            <div className="relative z-10 px-4 pt-4 space-y-3">
                {/* Search Bar */}
                <div className="bg-white rounded-2xl shadow-[0_4px_20px_rgba(0,0,0,0.08)] p-1 pr-2 flex items-center gap-2 border border-slate-50">
                    <div className="p-3">
                        <Search className="text-slate-400" size={20} />
                    </div>
                    <input 
                        className="flex-1 outline-none text-slate-700 placeholder-slate-400 text-sm font-medium bg-transparent" 
                        placeholder="Search hospital, pharmacy, clinic..." 
                        value={searchQuery}
                        onChange={(e) => setSearchQuery(e.target.value)}
                        onKeyDown={(e) => {
                            if (e.key === 'Enter' && userLocation) {
                                searchNearbyHospitals(userLocation);
                            }
                        }}
                    />
                    <button 
                        onClick={centerOnUser}
                        className="p-2.5 text-teal-600 hover:bg-teal-50 rounded-xl transition-colors"
                        title="Find hospitals near me"
                    >
                        <Locate size={20} />
                    </button>
                </div>
                
                {/* Filters */}
                <div className="flex gap-2 overflow-x-auto no-scrollbar pb-1 px-1">
                    <Chip 
                        label="Emergency" 
                        icon={<Siren size={14} />} 
                        active={activeFilter === 'emergency'} 
                        color="bg-red-500 text-white border-red-500 shadow-md shadow-red-200"
                        onClick={() => {
                            setActiveFilter('emergency');
                            setSearchQuery('hospital emergency');
                            if (userLocation) searchNearbyHospitals(userLocation);
                        }}
                    />
                    <Chip 
                        label="Hospitals" 
                        icon={<Shield size={14} />}
                        active={activeFilter === 'icu'}
                        onClick={() => {
                            setActiveFilter('icu');
                            setSearchQuery('hospital');
                            if (userLocation) searchNearbyHospitals(userLocation);
                        }}
                    />
                    <Chip 
                        label="Pharmacy" 
                        icon={<Clock size={14} />}
                        active={activeFilter === '24h'}
                        onClick={() => {
                            setActiveFilter('24h');
                            setSearchQuery('pharmacy medical store');
                            if (userLocation) searchNearbyHospitals(userLocation);
                        }}
                    />
                </div>

                {/* Find Near Me Button */}
                <button 
                    onClick={centerOnUser}
                    disabled={isSearching || !userLocation}
                    className="w-full bg-gradient-to-r from-teal-500 to-teal-600 text-white py-3 rounded-xl font-bold text-sm shadow-lg shadow-teal-200 flex items-center justify-center gap-2 active:scale-[0.98] transition-all disabled:opacity-50"
                >
                    {isSearching ? (
                        <>
                            <Loader2 size={18} className="animate-spin" />
                            Searching nearby...
                        </>
                    ) : (
                        <>
                            <Locate size={18} />
                            Find Hospitals Near Me
                        </>
                    )}
                </button>
            </div>

            {/* Selected Hospital Popup */}
            {selectedHospital && (
                <div className="absolute top-48 left-4 right-4 z-20 bg-white rounded-2xl shadow-2xl p-4 border border-slate-100">
                    <button 
                        onClick={() => setSelectedHospital(null)}
                        className="absolute top-3 right-3 p-1 hover:bg-slate-100 rounded-full"
                    >
                        <X size={18} className="text-slate-400" />
                    </button>
                    <h3 className="font-bold text-slate-900 pr-8">{selectedHospital.name}</h3>
                    <p className="text-slate-500 text-sm mt-1">{selectedHospital.vicinity}</p>
                    <div className="flex items-center gap-3 mt-2 text-sm">
                        {selectedHospital.rating && (
                            <span className="flex items-center gap-1 text-amber-600 font-medium">
                                <Star size={14} fill="currentColor" /> {selectedHospital.rating}
                            </span>
                        )}
                        <span className="text-slate-500">
                            {selectedHospital.distance?.toFixed(1)} km away
                        </span>
                        {selectedHospital.opening_hours?.open_now !== undefined && (
                            <span className={`text-xs font-bold px-2 py-0.5 rounded-full ${selectedHospital.opening_hours.open_now ? 'bg-emerald-50 text-emerald-600' : 'bg-red-50 text-red-600'}`}>
                                {selectedHospital.opening_hours.open_now ? 'Open' : 'Closed'}
                            </span>
                        )}
                    </div>
                    <div className="flex gap-2 mt-3">
                        <button 
                            onClick={() => openInGoogleMaps(selectedHospital)}
                            className="flex-1 bg-teal-500 text-white py-2 rounded-lg font-medium text-sm flex items-center justify-center gap-2"
                        >
                            <Navigation size={16} /> Directions
                        </button>
                        <button 
                            onClick={() => getDirections(selectedHospital)}
                            className="px-4 bg-slate-100 text-slate-700 py-2 rounded-lg font-medium text-sm flex items-center justify-center gap-2"
                        >
                            <Route size={16} /> Route
                        </button>
                    </div>
                </div>
            )}

            {/* 3. Draggable Bottom Sheet */}
            <div 
                ref={sheetRef}
                className="absolute bottom-0 left-0 right-0 z-10 bg-slate-50 rounded-t-[2rem] shadow-[0_-8px_30px_rgba(0,0,0,0.15)] overflow-hidden flex flex-col border-t border-white/50 transition-all duration-300 ease-out"
                style={{ height: getSheetHeight() }}
            >
                {/* Draggable Handle bar */}
                <div 
                    className="py-3 cursor-grab active:cursor-grabbing touch-none"
                    onTouchStart={handleDragStart}
                    onTouchEnd={handleDragEnd}
                    onMouseDown={handleDragStart}
                    onMouseUp={handleDragEnd}
                >
                    <div className="w-12 h-1.5 bg-slate-300 rounded-full mx-auto" />
                    {/* Position indicators */}
                    <div className="flex justify-center gap-1 mt-2">
                        <div className={`w-1.5 h-1.5 rounded-full transition-colors ${sheetPosition === 'collapsed' ? 'bg-teal-500' : 'bg-slate-300'}`} />
                        <div className={`w-1.5 h-1.5 rounded-full transition-colors ${sheetPosition === 'half' ? 'bg-teal-500' : 'bg-slate-300'}`} />
                        <div className={`w-1.5 h-1.5 rounded-full transition-colors ${sheetPosition === 'full' ? 'bg-teal-500' : 'bg-slate-300'}`} />
                    </div>
                </div>
                
                <div className="overflow-y-auto px-4 pb-20 space-y-4 flex-1">
                    
                    {/* Live Ambulance Card - Compact */}
                    <div className="bg-white rounded-2xl p-4 shadow-sm border border-slate-100 relative overflow-hidden">
                        <div className="absolute top-0 left-0 w-1.5 h-full bg-teal-500"></div>
                        <div className="flex justify-between items-center">
                            <div>
                                <div className="flex items-center gap-2 mb-1">
                                    <span className="w-2 h-2 bg-emerald-500 rounded-full animate-pulse"></span>
                                    <span className="text-xs font-bold text-emerald-600 tracking-wider uppercase">Live Status</span>
                                </div>
                                <h3 className="text-base font-bold text-slate-900">
                                    {activeRequest ? `Ambulance ${activeRequest.status}` : 'No active ambulance'}
                                </h3>
                            </div>
                            <button
                                onClick={handleTrackLive}
                                className="bg-teal-50 text-teal-700 px-3 py-1.5 rounded-lg text-xs font-bold hover:bg-teal-100 transition-colors"
                            >
                                Track Live
                            </button>
                        </div>
                    </div>

                    {/* Nearest Hospitals Header */}
                    <div className="flex justify-between items-center px-1">
                        <h3 className="font-bold text-xl text-slate-900">
                            Nearest Hospitals
                            {nearbyHospitals.length > 0 && (
                                <span className="text-sm font-normal text-slate-400 ml-2">({nearbyHospitals.length} found)</span>
                            )}
                        </h3>
                        <button 
                            onClick={centerOnUser}
                            className="text-teal-600 text-xs font-bold flex items-center gap-1 hover:bg-teal-50 px-2 py-1 rounded-lg transition-colors"
                        >
                            <Locate size={14} /> Refresh
                        </button>
                    </div>

                    {/* Hospital List */}
                    <div className="space-y-4">
                        {isSearching ? (
                            <div className="flex items-center justify-center py-8 text-slate-500">
                                <Loader2 size={24} className="animate-spin mr-2" />
                                Searching nearby hospitals...
                            </div>
                        ) : nearbyHospitals.length === 0 ? (
                            <div className="text-center py-8">
                                <MapPin size={32} className="mx-auto text-slate-300 mb-2" />
                                <p className="text-sm text-slate-500">No nearby hospitals found.</p>
                                <button 
                                    onClick={centerOnUser}
                                    className="mt-3 text-teal-600 text-sm font-medium"
                                >
                                    Try searching again
                                </button>
                            </div>
                        ) : (
                            nearbyHospitals.slice(0, 10).map((hospital, index) => (
                                <HospitalCard 
                                    key={hospital.place_id}
                                    index={index + 1}
                                    name={hospital.name}
                                    address={hospital.vicinity}
                                    distance={hospital.distance?.toFixed(1) || '—'}
                                    rating={hospital.rating}
                                    ratingsCount={hospital.user_ratings_total}
                                    isOpen={hospital.opening_hours?.open_now}
                                    onSelect={() => {
                                        setSelectedHospital(hospital);
                                        mapInstanceRef.current?.panTo({
                                            lat: hospital.geometry.location.lat(),
                                            lng: hospital.geometry.location.lng()
                                        });
                                        mapInstanceRef.current?.setZoom(16);
                                    }}
                                    onDirections={() => openInGoogleMaps(hospital)}
                                />
                            ))
                        )}
                    </div>
                </div>

                {/* Floating SOS Button */}
                <div className="absolute bottom-6 left-1/2 transform -translate-x-1/2 z-20">
                     <button className="w-16 h-16 bg-red-500 rounded-2xl rotate-45 flex items-center justify-center shadow-2xl shadow-red-300 border-[3px] border-white active:scale-95 transition-transform group">
                        <span className="-rotate-45 font-bold text-white text-lg tracking-wider group-hover:animate-pulse">SOS</span>
                     </button>
                </div>
            </div>
        </div>
    );
};

const Chip = ({ label, icon, active, color, onClick }: { label: string, icon?: React.ReactNode, active?: boolean, color?: string, onClick?: () => void }) => (
    <button 
        onClick={onClick}
        className={`flex items-center gap-1.5 px-4 py-2.5 rounded-full text-xs font-bold whitespace-nowrap border shadow-sm transition-all active:scale-95 ${active ? (color || 'bg-teal-500 text-white border-teal-500 shadow-md shadow-teal-200') : 'bg-white text-slate-600 border-slate-200 hover:border-teal-300'}`}
    >
        {icon}
        {label}
    </button>
);

interface HospitalCardProps {
    index: number;
    name: string;
    address: string;
    distance: string;
    rating?: number;
    ratingsCount?: number;
    isOpen?: boolean;
    onSelect: () => void;
    onDirections: () => void;
}

const HospitalCard = ({ index, name, address, distance, rating, ratingsCount, isOpen, onSelect, onDirections }: HospitalCardProps) => (
    <div 
        className="bg-white p-4 rounded-2xl border border-slate-100 shadow-[0_2px_8px_rgba(0,0,0,0.04)] active:scale-[0.99] transition-transform cursor-pointer"
        onClick={onSelect}
    >
        <div className="flex gap-4 mb-3">
            {/* Index number */}
            <div className="w-10 h-10 bg-teal-50 rounded-full flex items-center justify-center flex-shrink-0 border-2 border-teal-200">
                <span className="text-teal-700 font-bold text-lg">{index}</span>
            </div>
            
            <div className="flex-1 min-w-0">
                <div className="flex justify-between items-start gap-2 mb-1">
                    <h4 className="font-bold text-slate-900 text-base leading-tight truncate">{name}</h4>
                    {isOpen !== undefined && (
                        <span className={`text-[10px] font-bold px-2 py-1 rounded-md uppercase tracking-wide flex-shrink-0 ${isOpen ? 'bg-emerald-50 text-emerald-600' : 'bg-red-50 text-red-600'}`}>
                            {isOpen ? 'Open' : 'Closed'}
                        </span>
                    )}
                </div>
                <p className="text-slate-500 text-xs mb-2 truncate">{address}</p>
                
                <div className="flex items-center gap-3 text-xs">
                    <span className="flex items-center gap-1 font-bold text-slate-700">
                        <MapPin size={14} className="text-teal-500"/> {distance} km
                    </span>
                    {rating && (
                        <span className="flex items-center gap-1 text-amber-600 font-medium">
                            <Star size={14} fill="currentColor" /> {rating.toFixed(1)}
                            {ratingsCount && <span className="text-slate-400">({ratingsCount})</span>}
                        </span>
                    )}
                </div>
            </div>
        </div>
        
        <div className="flex gap-2">
            <button 
                onClick={(e) => {
                    e.stopPropagation();
                    onDirections();
                }}
                className="flex-1 bg-teal-500 text-white py-2.5 rounded-xl font-bold text-sm shadow-md shadow-teal-100 flex items-center justify-center gap-2 active:bg-teal-600 transition-colors"
            >
                <Navigation size={16} /> Get Directions
            </button>
            <button 
                onClick={(e) => {
                    e.stopPropagation();
                    // Call ambulance functionality
                }}
                className="w-12 bg-red-50 text-red-600 rounded-xl flex items-center justify-center active:bg-red-100 transition-colors"
            >
                <Phone size={18} />
            </button>
        </div>
    </div>
);

export default MapsScreen;